"""Pydantic schemas and truthful Engine Status catalog."""

from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel

StageStatus = Literal["pending", "running", "done", "skipped", "error"]
ImplBadge = Literal["real", "partial", "heuristic", "simulated", "missing"]


class StageState(BaseModel):
    key: str
    label: str
    status: StageStatus = "pending"
    duration_ms: Optional[float] = None
    badge: ImplBadge = "real"
    badge_note: str = ""


class PreprocessOptions(BaseModel):
    resize: bool = True
    grayscale: bool = True
    denoise: bool = True
    clahe: bool = True
    threshold: bool = True
    deskew: bool = True
    feed_preprocessed_to_ocr: bool = False


class JobSummary(BaseModel):
    job_id: str
    filename: str
    file_type: Literal["pdf", "image"]
    file_size: int
    status: Literal["queued", "running", "completed", "failed"]
    created_at: str
    started_at: Optional[str] = None
    completed_at: Optional[str] = None
    total_duration_ms: Optional[float] = None
    error: Optional[str] = None
    stages: List[StageState] = []
    available_files: List[str] = []
    stats: Dict[str, Any] = {}
    preprocess_options: Optional[PreprocessOptions] = None
    run_benchmark: bool = True


PIPELINE_STAGE_DEFS: List[Dict[str, str]] = [
    {
        "key": "metadata",
        "label": "Metadata",
        "badge": "real",
        "badge_note": "pypdf & PyMuPDF metadata + heuristic DocumentClassifier.",
    },
    {
        "key": "text",
        "label": "Text",
        "badge": "real",
        "badge_note": "pdfminer.six character runs + PyMuPDF page metrics + ligature/super/subscript normalization.",
    },
    {
        "key": "layout",
        "label": "Layout",
        "badge": "partial",
        "badge_note": "Uses HierarchyBuilder heuristics; StageLayout DocLayout-YOLO override is currently a placeholder stub.",
    },
    {
        "key": "tables",
        "label": "Tables",
        "badge": "partial",
        "badge_note": "Real pdfplumber table extraction; TableModel Transformer bounding box & IoU (0.95) are simulated.",
    },
    {
        "key": "math",
        "label": "Math",
        "badge": "heuristic",
        "badge_note": "Rule-based Unicode/regex parser (PDF) and 2D spatial layout tree builder (Image OCR); no neural Pix2Tex/Nougat.",
    },
    {
        "key": "semantic",
        "label": "Semantic",
        "badge": "heuristic",
        "badge_note": "Figure type heuristics + ChartModel scans nearby text rather than running ChartOCR vision inference.",
    },
    {
        "key": "fusion",
        "label": "Fusion",
        "badge": "heuristic",
        "badge_note": "Weighted consensus voting using font consistency, Jaccard text overlap, and style heuristics.",
    },
    {
        "key": "validation",
        "label": "Validation",
        "badge": "real",
        "badge_note": "Rule-based structural checks (H2 without H1, contact info as math, overlaps, missing LaTeX/MathML).",
    },
    {
        "key": "chunks",
        "label": "Chunks",
        "badge": "simulated",
        "badge_note": "RAG chunks & capitalized-word KG are real; 32-dim embeddings are deterministic placeholder vectors.",
    },
    {
        "key": "output",
        "label": "Output",
        "badge": "real",
        "badge_note": "Exports hybrid_hierarchy.{json,md,html,xml,tex} into an isolated per-job output directory.",
    },
]


def get_initial_stages(file_type: Literal["pdf", "image"]) -> List[StageState]:
    image_active = {"math", "semantic", "fusion", "validation", "chunks", "output"}
    stages: List[StageState] = []
    for item in PIPELINE_STAGE_DEFS:
        status: StageStatus = "pending"
        if file_type == "image" and item["key"] not in image_active:
            status = "skipped"
        stages.append(
            StageState(
                key=item["key"],
                label=item["label"],
                status=status,
                badge=item["badge"],  # type: ignore[arg-type]
                badge_note=item["badge_note"],
            )
        )
    return stages


def build_engine_status_catalog(weights_dir) -> List[Dict[str, Any]]:
    yolo_weights = weights_dir / "doclayout_yolo" / "doclayout_yolo.pt"
    return [
        {
            "component": "PDF Extraction (PyMuPDF, pdfminer.six, pdfplumber, pypdf)",
            "category": "Adapters",
            "status": "real",
            "details": "Full multi-library extraction of metadata, characters, bounding boxes, fonts, tables, images, and links.",
        },
        {
            "component": "Image Preprocessing (OpenCV)",
            "category": "Preprocess",
            "status": "real",
            "details": "Supports resize, grayscale, fastNlMeansDenoising, CLAHE contrast, adaptive threshold, and minAreaRect deskew.",
        },
        {
            "component": "OCR Engine (PaddleOCR)",
            "category": "Models",
            "status": "real",
            "details": "Runs PaddleOCR (lang='en', MKLDNN disabled for Windows stability). Lazy-loaded on the first image job.",
        },
        {
            "component": "DocLayout-YOLO Weights",
            "category": "Models",
            "status": "real" if yolo_weights.exists() else "missing",
            "details": (
                f"Found weights at {yolo_weights.name}."
                if yolo_weights.exists()
                else "weights/doclayout_yolo/doclayout_yolo.pt is not present locally; layout falls back to HierarchyBuilder heuristics."
            ),
        },
        {
            "component": "StageLayout YOLO Override",
            "category": "Pipeline",
            "status": "partial",
            "details": "Stage 3 currently contains a placeholder pass block for DocLayout-YOLO verification.",
        },
        {
            "component": "RapidOCR Fallback (models/rapidocr_model.py)",
            "category": "Models",
            "status": "missing",
            "details": "Dependency is listed in requirements.txt, but models/rapidocr_model.py is currently empty.",
        },
        {
            "component": "Equation Parsing (EquationModel & StageMath)",
            "category": "Models",
            "status": "heuristic",
            "details": "Rule-based Unicode/regex LaTeX conversion and 2D spatial layout tree reconstruction (no Pix2Tex/Nougat neural model).",
        },
        {
            "component": "Table Consensus Voting (TableModel)",
            "category": "Models",
            "status": "partial",
            "details": "Extracts real pdfplumber table grids; Table Transformer bbox and IoU (0.95) are simulated.",
        },
        {
            "component": "Chart Extraction (ChartModel)",
            "category": "Models",
            "status": "heuristic",
            "details": "Scans nearby page text for numbers and words instead of running ChartOCR vision inference.",
        },
        {
            "component": "Chunk Embeddings (StageChunks)",
            "category": "Pipeline",
            "status": "simulated",
            "details": "Generates deterministic 32-dim placeholder vectors instead of neural embeddings.",
        },
        {
            "component": "Extraction Benchmark (benchmark.py)",
            "category": "Evaluation",
            "status": "partial",
            "details": "Measures real processing times and character consensus length; memory overhead and F1 estimates are heuristic/hardcoded.",
        },
    ]
