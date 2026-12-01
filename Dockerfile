# Stage 1: Build React + Vite frontend
FROM node:24-slim AS frontend
WORKDIR /app/frontend

COPY app_build/frontend/package.json app_build/frontend/package-lock.json ./
RUN npm ci

COPY app_build/frontend/ ./
RUN npm run build

# Stage 2: Python backend + static frontend
FROM python:3.13-slim
WORKDIR /app/backend

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PORT=10000 \
    STATIC_DIR=/app/static \
    ENABLE_SIMULATION_CACHE=true

COPY app_build/backend/requirements.txt ./
RUN pip install --no-cache-dir --upgrade pip && \
    if grep -qi "sentence-transformers" requirements.txt; then \
      pip install --no-cache-dir torch --index-url https://download.pytorch.org/whl/cpu; \
    fi && \
    pip install --no-cache-dir -r requirements.txt

COPY app_build/backend/ ./
COPY --from=frontend /app/frontend/dist /app/static

EXPOSE 10000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
    CMD python -c "import os, urllib.request; urllib.request.urlopen(f'http://127.0.0.1:{os.environ.get(\"PORT\", \"10000\")}/health', timeout=3)"

CMD ["sh", "-c", "uvicorn main:app --host 0.0.0.0 --port ${PORT:-10000} --workers 1 --proxy-headers --forwarded-allow-ips='*'"]
