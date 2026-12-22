# Workspace Guide (IDP-420 + Web Workbench)

## Directory Structure
- `IDP-420/` — Core hybrid document extraction engine (PDF + Image OCR, 10-stage pipeline, Document Graph, multi-format exporter).
- `web/backend/` — Thin FastAPI API server wrapping `IDP-420/` with async background jobs, SSE log streaming, and isolated per-job directories (`web/jobs/<job_id>/`).
- `web/frontend/` — React + Vite + TypeScript editorial workbench UI.
- `web/requirements.txt` — Web-only Python dependencies (kept separate from `IDP-420/requirements.txt`).

## Run Commands

### 1. Core IDP-420 Engine (Interactive GUI File Picker)
```powershell
.\run.bat
```
Or headless CLI invocation (optional `--file` flag):
```powershell
cd IDP-420
..\.venv\Scripts\python.exe main.py --file data\input\math_test.pdf
```

### 2. Web Backend (FastAPI)
Install once:
```powershell
.\.venv\Scripts\python.exe -m pip install -r web\requirements.txt
```
Run:
```powershell
.\.venv\Scripts\python.exe -m uvicorn web.backend.main:app --host 127.0.0.1 --port 8000 --reload
```

### 3. Web Frontend (React + Vite)
Install once:
```powershell
npm --prefix web\frontend install
```
Run:
```powershell
npm --prefix web\frontend run dev
```
Build check:
```powershell
npm --prefix web\frontend run build
```

Open `http://127.0.0.1:5173`. Vite proxies `/api/*` to `http://127.0.0.1:8000`.

## Core Engine Test Scripts
```powershell
cd IDP-420
..\.venv\Scripts\python.exe test_doclayout.py
..\.venv\Scripts\python.exe test_image_classifier.py
..\.venv\Scripts\python.exe test_image_extractor.py
..\.venv\Scripts\python.exe test_image_utils.py
..\.venv\Scripts\python.exe test_ocr.py
..\.venv\Scripts\python.exe test_preprocessor.py
```

## Notes
- Windows PaddleOCR stability requires `FLAGS_use_mkldnn=0` and `PADDLE_PDX_ENABLE_MKLDNN_BYDEFAULT=0` (set automatically in `IDP-420/main.py` and `web/backend/runner.py`).
- `IDP-420/weights/doclayout_yolo/doclayout_yolo.pt` is not bundled locally; layout falls back to `HierarchyBuilder` heuristics.
- Use the **Engine Status** drawer in the web app to inspect real vs. partial/heuristic/simulated components.
