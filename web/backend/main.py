"""FastAPI server wrapping the IDP-420 hybrid document extraction engine."""

import asyncio
import json
import shutil
import sys
from pathlib import Path
from queue import Empty, Queue
from typing import Optional

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse

from .config import (
    ALLOWED_DOWNLOAD_FILES,
    ALLOWED_EXTENSIONS,
    ALLOWED_IMAGE_EXTENSIONS,
    ALLOWED_PDF_EXTENSIONS,
    IDP_ROOT,
    MAX_UPLOAD_BYTES,
    MAX_UPLOAD_MB,
    SAMPLES_DIR,
    WEIGHTS_DIR,
)
from .jobs import job_manager
from .models import PreprocessOptions, build_engine_status_catalog
from .runner import start_job_thread

app = FastAPI(title="IDP-420 Web API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _check_module(name: str) -> bool:
    try:
        __import__(name)
        return True
    except Exception:
        return False


@app.get("/api/health")
def health():
    yolo_weights = WEIGHTS_DIR / "doclayout_yolo" / "doclayout_yolo.pt"
    return {
        "status": "ok",
        "python": sys.version.split()[0],
        "max_upload_mb": MAX_UPLOAD_MB,
        "libraries": {
            "pymupdf": _check_module("fitz"),
            "pdfminer": _check_module("pdfminer"),
            "pdfplumber": _check_module("pdfplumber"),
            "pypdf": _check_module("pypdf"),
            "opencv": _check_module("cv2"),
            "paddleocr": _check_module("paddleocr"),
            "rapidocr": _check_module("rapidocr_onnxruntime"),
            "ultralytics": _check_module("ultralytics"),
        },
        "weights": {
            "doclayout_yolo_present": yolo_weights.exists(),
            "doclayout_yolo_path": str(yolo_weights.relative_to(IDP_ROOT)),
        },
    }


@app.get("/api/engine-status")
def engine_status():
    yolo_weights = WEIGHTS_DIR / "doclayout_yolo" / "doclayout_yolo.pt"
    return {
        "components": build_engine_status_catalog(WEIGHTS_DIR),
        "weights_notice": (
            None
            if yolo_weights.exists()
            else "Missing optional local weight: weights/doclayout_yolo/doclayout_yolo.pt. Layout falls back to HierarchyBuilder heuristics."
        ),
    }


@app.get("/api/samples")
def list_samples():
    if not SAMPLES_DIR.exists():
        return {"samples": []}
    items = []
    for p in sorted(SAMPLES_DIR.iterdir()):
        if p.is_file() and p.suffix.lower() in ALLOWED_EXTENSIONS:
            ftype = "pdf" if p.suffix.lower() in ALLOWED_PDF_EXTENSIONS else "image"
            items.append(
                {
                    "name": p.name,
                    "size": p.stat().st_size,
                    "file_type": ftype,
                }
            )
    return {"samples": items}


@app.get("/api/jobs")
def list_jobs():
    return {"jobs": [j.model_dump() for j in job_manager.list_jobs()]}


@app.post("/api/jobs", status_code=202)
async def create_job(
    file: Optional[UploadFile] = File(default=None),
    sample_name: Optional[str] = Form(default=None),
    options: Optional[str] = Form(default=None),
    run_benchmark: bool = Form(default=True),
):
    if not file and not sample_name:
        raise HTTPException(status_code=400, detail="Provide either an uploaded file or a sample_name.")

    preprocess_opts = PreprocessOptions()
    if options:
        try:
            parsed = json.loads(options)
            preprocess_opts = PreprocessOptions(**parsed)
        except Exception as exc:
            raise HTTPException(status_code=400, detail=f"Invalid preprocessing options JSON: {exc}")

    if sample_name:
        safe_sample = Path(sample_name).name
        source_path = SAMPLES_DIR / safe_sample
        if not source_path.exists() or not source_path.is_file():
            raise HTTPException(status_code=404, detail=f"Sample file not found: {safe_sample}")
        ext = source_path.suffix.lower()
        if ext not in ALLOWED_EXTENSIONS:
            raise HTTPException(status_code=400, detail=f"Unsupported file extension: {ext}")
        file_size = source_path.stat().st_size
        if file_size > MAX_UPLOAD_BYTES:
            raise HTTPException(status_code=413, detail=f"File exceeds {MAX_UPLOAD_MB} MB limit.")
        file_type = "pdf" if ext in ALLOWED_PDF_EXTENSIONS else "image"
        job = job_manager.create_job(
            filename=safe_sample,
            file_type=file_type,
            file_size=file_size,
            preprocess_options=preprocess_opts if file_type == "image" else None,
            run_benchmark=run_benchmark if file_type == "pdf" else False,
        )
        shutil.copy2(source_path, job.input_path)
    else:
        assert file is not None
        filename = Path(file.filename or "upload").name
        ext = Path(filename).suffix.lower()
        if ext not in ALLOWED_EXTENSIONS:
            raise HTTPException(
                status_code=400,
                detail=f"Unsupported file extension '{ext}'. Allowed: {', '.join(sorted(ALLOWED_EXTENSIONS))}",
            )
        content = await file.read()
        if len(content) == 0:
            raise HTTPException(status_code=400, detail="Uploaded file is empty.")
        if len(content) > MAX_UPLOAD_BYTES:
            raise HTTPException(status_code=413, detail=f"File exceeds {MAX_UPLOAD_MB} MB upload limit.")

        file_type = "pdf" if ext in ALLOWED_PDF_EXTENSIONS else "image"
        if file_type == "pdf" and not content[:5].startswith(b"%PDF-"):
            raise HTTPException(status_code=400, detail="File does not appear to be a valid PDF (missing %PDF- header).")

        job = job_manager.create_job(
            filename=filename,
            file_type=file_type,
            file_size=len(content),
            preprocess_options=preprocess_opts if file_type == "image" else None,
            run_benchmark=run_benchmark if file_type == "pdf" else False,
        )
        job.input_path.write_bytes(content)

        if file_type == "image":
            try:
                from PIL import Image
                with Image.open(job.input_path) as im:
                    im.verify()
            except Exception as exc:
                job_manager.delete(job.summary.job_id)
                raise HTTPException(status_code=400, detail=f"Unreadable or corrupted image file: {exc}")

    start_job_thread(job)
    return {
        "job_id": job.summary.job_id,
        "status": job.summary.status,
        "summary": job.summary.model_dump(),
    }


@app.get("/api/jobs/{job_id}")
def get_job(job_id: str):
    job = job_manager.get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found.")
    return {
        "summary": job.summary.model_dump(),
        "logs": job.logs,
        "image_meta": job.image_meta,
    }


@app.get("/api/jobs/{job_id}/events")
async def stream_job_events(job_id: str):
    job = job_manager.get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found.")

    async def event_generator():
        q: Queue = Queue()
        with job.lock:
            snapshot = {
                "type": "snapshot",
                "summary": job.summary.model_dump(),
                "logs": list(job.logs),
            }
            if job.summary.status not in ("completed", "failed"):
                job.subscribers.append(q)

        yield f"data: {json.dumps(snapshot)}\n\n"
        if snapshot["summary"]["status"] in ("completed", "failed"):
            return

        try:
            while True:
                try:
                    event = await asyncio.get_event_loop().run_in_executor(None, lambda: q.get(timeout=0.5))
                    yield f"data: {json.dumps(event)}\n\n"
                    if event.get("type") == "status" and event.get("status") in ("completed", "failed"):
                        return
                except Empty:
                    if job.summary.status in ("completed", "failed"):
                        return
                    yield ": keep-alive\n\n"
        finally:
            with job.lock:
                if q in job.subscribers:
                    job.subscribers.remove(q)

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@app.get("/api/jobs/{job_id}/result")
def get_job_result(job_id: str):
    job = job_manager.get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found.")
    if job.summary.status != "completed":
        raise HTTPException(status_code=409, detail=f"Job is not completed (status={job.summary.status}).")

    def _read_text(name: str) -> Optional[str]:
        p = job.output_dir / name
        if p.exists():
            return p.read_text(encoding="utf-8", errors="replace")
        return None

    json_text = _read_text("hybrid_hierarchy.json")
    document_graph = json.loads(json_text) if json_text else None

    return {
        "summary": job.summary.model_dump(),
        "document_graph": document_graph,
        "outputs": {
            "json": json_text,
            "md": _read_text("hybrid_hierarchy.md"),
            "html": _read_text("hybrid_hierarchy.html"),
            "xml": _read_text("hybrid_hierarchy.xml"),
            "tex": _read_text("hybrid_hierarchy.tex"),
        },
        "benchmark": job.benchmark,
        "extracted_views": job.extracted_views,
        "has_preprocessed_image": (job.output_dir / "preprocessed.png").exists(),
        "image_meta": job.image_meta,
    }


@app.get("/api/jobs/{job_id}/files/{filename}")
def download_job_file(job_id: str, filename: str):
    job = job_manager.get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found.")
    if filename not in ALLOWED_DOWNLOAD_FILES:
        raise HTTPException(status_code=400, detail="Invalid file name requested.")
    target = (job.output_dir / filename).resolve()
    if not str(target).startswith(str(job.output_dir.resolve())) or not target.exists():
        raise HTTPException(status_code=404, detail="File not found.")
    return FileResponse(path=str(target), filename=f"{Path(job.summary.filename).stem}_{filename}")


@app.delete("/api/jobs/{job_id}")
def delete_job(job_id: str):
    deleted = job_manager.delete(job_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Job not found.")
    return JSONResponse({"deleted": True, "job_id": job_id})
