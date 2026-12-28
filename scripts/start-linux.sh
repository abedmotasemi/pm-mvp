#!/usr/bin/env bash
set -euo pipefail

IMAGE_NAME="pm-mvp-app"
CONTAINER_NAME="pm-mvp-container"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
DATA_DIR="$ROOT_DIR/data"

cd "$ROOT_DIR"
mkdir -p "$DATA_DIR"

if docker ps -a --format '{{.Names}}' | grep -Fxq "$CONTAINER_NAME"; then
  docker rm -f "$CONTAINER_NAME" >/dev/null
fi

docker build -t "$IMAGE_NAME" .

if [[ -f .env ]]; then
  docker run -d --name "$CONTAINER_NAME" -p 8000:8000 -v "$DATA_DIR:/app/data" --env-file .env "$IMAGE_NAME"
else
  docker run -d --name "$CONTAINER_NAME" -p 8000:8000 -v "$DATA_DIR:/app/data" "$IMAGE_NAME"
fi

if command -v curl >/dev/null 2>&1; then
  ready=0
  for _ in {1..30}; do
    if curl -fsS http://127.0.0.1:8000/api/health >/dev/null 2>&1; then
      ready=1
      break
    fi
    sleep 1
  done

  if [[ $ready -eq 0 ]]; then
    echo "Container started but app readiness check did not pass yet."
  fi
fi

echo "App is running at http://localhost:8000"
