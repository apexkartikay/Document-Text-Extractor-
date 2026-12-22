FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    FLAGS_use_mkldnn=0 \
    PADDLE_PDX_ENABLE_MKLDNN_BYDEFAULT=0 \
    PORT=8000

# System libraries needed by OpenCV and PaddleOCR on Linux
RUN apt-get update && apt-get install -y --no-install-recommends \
    libgl1 \
    libglib2.0-0 \
    libgomp1 \
    libsm6 \
    libxext6 \
    libxrender1 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Install Python dependencies (web API + core extraction engine)
COPY web/requirements.txt /app/web/requirements.txt
COPY IDP-420/requirements.txt /app/IDP-420/requirements.txt

RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir -r /app/web/requirements.txt && \
    pip install --no-cache-dir -r /app/IDP-420/requirements.txt

# Copy backend and core engine
COPY IDP-420 /app/IDP-420
COPY web/backend /app/web/backend

# Create runtime directories
RUN mkdir -p /app/web/jobs /app/IDP-420/temp /app/IDP-420/uploads /app/IDP-420/logs

EXPOSE 8000

CMD ["sh", "-c", "uvicorn web.backend.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
