"""In-memory job registry with isolated per-job directories and retention cleanup."""

import shutil
import threading
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from queue import Queue
from typing import Any, Dict, List, Optional

from .config import JOB_RETENTION_MINUTES, JOBS_ROOT
from .models import JobSummary, PreprocessOptions, get_initial_stages


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class JobRecord:
    def __init__(
        self,
        job_id: str,
        filename: str,
        file_type: str,
        file_size: int,
        job_dir: Path,
        input_path: Path,
        preprocess_options: Optional[PreprocessOptions],
        run_benchmark: bool,
    ):
        self.summary = JobSummary(
            job_id=job_id,
            filename=filename,
            file_type=file_type,  # type: ignore[arg-type]
            file_size=file_size,
            status="queued",
            created_at=utc_now_iso(),
            stages=get_initial_stages(file_type),  # type: ignore[arg-type]
            preprocess_options=preprocess_options,
            run_benchmark=run_benchmark,
        )
        self.job_dir = job_dir
        self.input_path = input_path
        self.output_dir = job_dir / "output"
        self.temp_dir = job_dir / "temp_pages"
        self.output_dir.mkdir(parents=True, exist_ok=True)
        self.temp_dir.mkdir(parents=True, exist_ok=True)

        self.logs: List[Dict[str, Any]] = []
        self.benchmark: Optional[Dict[str, Any]] = None
        self.image_meta: Optional[Dict[str, Any]] = None
        self.extracted_views: Optional[Dict[str, Any]] = None
        self.subscribers: List[Queue] = []
        self.lock = threading.Lock()

    def emit(self, event_type: str, data: Dict[str, Any]) -> None:
        payload = {"type": event_type, "timestamp": utc_now_iso(), **data}
        with self.lock:
            if event_type == "log":
                self.logs.append(payload)
            dead: List[Queue] = []
            for q in self.subscribers:
                try:
                    q.put_nowait(payload)
                except Exception:
                    dead.append(q)
            for q in dead:
                if q in self.subscribers:
                    self.subscribers.remove(q)

    def log(self, message: str, level: str = "info") -> None:
        self.emit("log", {"level": level, "message": message})

    def set_stage(
        self,
        key: str,
        status: str,
        duration_ms: Optional[float] = None,
    ) -> None:
        with self.lock:
            for st in self.summary.stages:
                if st.key == key:
                    st.status = status  # type: ignore[assignment]
                    if duration_ms is not None:
                        st.duration_ms = round(duration_ms, 1)
                    break
        self.emit(
            "stage",
            {
                "key": key,
                "status": status,
                "duration_ms": round(duration_ms, 1) if duration_ms is not None else None,
            },
        )


class JobManager:
    def __init__(self) -> None:
        JOBS_ROOT.mkdir(parents=True, exist_ok=True)
        self._jobs: Dict[str, JobRecord] = {}
        self._lock = threading.Lock()

    def create_job(
        self,
        filename: str,
        file_type: str,
        file_size: int,
        preprocess_options: Optional[PreprocessOptions],
        run_benchmark: bool,
    ) -> JobRecord:
        self.prune_expired()
        job_id = uuid.uuid4().hex[:12]
        job_dir = JOBS_ROOT / job_id
        input_dir = job_dir / "input"
        input_dir.mkdir(parents=True, exist_ok=True)
        safe_name = Path(filename).name
        input_path = input_dir / safe_name

        record = JobRecord(
            job_id=job_id,
            filename=safe_name,
            file_type=file_type,
            file_size=file_size,
            job_dir=job_dir,
            input_path=input_path,
            preprocess_options=preprocess_options,
            run_benchmark=run_benchmark,
        )
        with self._lock:
            self._jobs[job_id] = record
        return record

    def get(self, job_id: str) -> Optional[JobRecord]:
        with self._lock:
            return self._jobs.get(job_id)

    def delete(self, job_id: str) -> bool:
        with self._lock:
            record = self._jobs.pop(job_id, None)
        if not record:
            return False
        if record.job_dir.exists():
            shutil.rmtree(record.job_dir, ignore_errors=True)
        return True

    def list_jobs(self) -> List[JobSummary]:
        with self._lock:
            return [r.summary for r in sorted(self._jobs.values(), key=lambda x: x.summary.created_at, reverse=True)]

    def prune_expired(self) -> None:
        cutoff = datetime.now(timezone.utc) - timedelta(minutes=JOB_RETENTION_MINUTES)
        to_remove: List[str] = []
        with self._lock:
            for job_id, record in self._jobs.items():
                if record.summary.status in ("queued", "running"):
                    continue
                created = datetime.fromisoformat(record.summary.created_at)
                if created < cutoff:
                    to_remove.append(job_id)
        for job_id in to_remove:
            self.delete(job_id)


job_manager = JobManager()
