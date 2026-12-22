"""Configuration for the IDP-420 Web Backend."""

import os
from pathlib import Path

WORKSPACE_ROOT = Path(__file__).resolve().parent.parent.parent
IDP_ROOT = WORKSPACE_ROOT / "IDP-420"
WEB_ROOT = WORKSPACE_ROOT / "web"
JOBS_ROOT = WEB_ROOT / "jobs"
SAMPLES_DIR = IDP_ROOT / "data" / "input"
WEIGHTS_DIR = IDP_ROOT / "weights"

ALLOWED_PDF_EXTENSIONS = {".pdf"}
ALLOWED_IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".bmp", ".tif", ".tiff", ".webp"}
ALLOWED_EXTENSIONS = ALLOWED_PDF_EXTENSIONS | ALLOWED_IMAGE_EXTENSIONS

MAX_UPLOAD_MB = int(os.environ.get("IDP_MAX_UPLOAD_MB", "50"))
MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024

JOB_RETENTION_MINUTES = int(os.environ.get("IDP_JOB_RETENTION_MINUTES", "60"))

OUTPUT_FILENAMES = [
    "hybrid_hierarchy.json",
    "hybrid_hierarchy.md",
    "hybrid_hierarchy.html",
    "hybrid_hierarchy.xml",
    "hybrid_hierarchy.tex",
    "hybrid_hierarchy.pdf",
    "preprocessed.png",
]

ALLOWED_DOWNLOAD_FILES = set(OUTPUT_FILENAMES)
