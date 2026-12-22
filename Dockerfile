# Stage 1: build the React UI
FROM node:22-slim AS web
WORKDIR /web
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
# The UI shows Ametone's version from pyproject.toml (vite.config.ts reads ../pyproject.toml).
COPY pyproject.toml /pyproject.toml
RUN npm run build

# Stage 2: application
# Use an official Python runtime as a parent image
FROM python:3.13-slim

# Set environment variables
ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1

# User/Group ID for running the app (match your host volume owner)
ENV PUID=568
ENV PGID=568

# SAVE_DIRECTORY: where the library is kept, with its .ametone folder. Unset: files go to the browser.
# ENV SAVE_DIRECTORY=/music

# Work cache and metadata.db, kept apart from the library. Disposable: the index is rebuilt from the sidecars.
ENV CACHE_DIRECTORY=/cache

# Set the working directory in the container
WORKDIR /app

# Pre-create the cache mount point (entrypoint chowns it to PUID:PGID at runtime)
RUN mkdir -p /cache

# Install system dependencies
# ffmpeg for audio, gosu for privilege dropping, gcc/python3-dev for C extensions (audioop-lts)
RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg \
    gosu \
    gcc \
    python3-dev \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists/*

# Deno: a JavaScript runtime some source plugins need. The core downloads nothing itself; source plugins
# (AMETONE_PLUGINS) do, and may use this.
COPY --from=docker.io/denoland/deno:bin /deno /usr/local/bin/deno

# Copy entrypoint script and set permissions
COPY entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh

# Copy the rest of the application code
COPY . .

# Built React UI (served by FastAPI when present)
COPY --from=web /web/dist /app/frontend/dist

# Install Python dependencies
RUN pip install --no-cache-dir .

# Expose the port the app runs on
EXPOSE 8000

# Healthy when the server answers its config (a fresh or signed-out server answers it too).
HEALTHCHECK --interval=60s --timeout=5s --start-period=60s --retries=3 \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/config', timeout=4)" || exit 1

# Use entrypoint to handle user setup at runtime
ENTRYPOINT ["/entrypoint.sh"]

# Command to run the application
# The UI is in /app/frontend/dist (the installed package cannot find it next to itself).
ENV AMETONE_UI_DIR=/app/frontend/dist
CMD ["uvicorn", "ametone.app:app", "--host", "0.0.0.0", "--port", "8000", "--timeout-graceful-shutdown", "2", "--timeout-keep-alive", "60", "--no-server-header"]