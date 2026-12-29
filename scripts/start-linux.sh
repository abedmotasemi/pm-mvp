#!/usr/bin/env bash
set -euo pipefail

IMAGE_NAME="pm-mvp-app"
CONTAINER_NAME="pm-mvp-container"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
DATA_DIR="$ROOT_DIR/data"

cd "$ROOT_DIR"
mkdir -p "$DATA_DIR"

docker build -t "$IMAGE_NAME" .

if docker ps -a --format '{{.Names}}' | grep -Fxq "$CONTAINER_NAME"; then
  docker rm -f "$CONTAINER_NAME" >/dev/null
fi

args=(
  --name "$CONTAINER_NAME"
  --user "$(id -u):$(id -g)"
  -p 127.0.0.1:8000:8000
  -v "$DATA_DIR:/app/data"
)
if [[ -f .env ]]; then
  args+=(--env-file .env)
fi
docker run -d "${args[@]}" "$IMAGE_NAME" >/dev/null

for _ in {1..30}; do
  if curl -fsS http://127.0.0.1:8000/api/health >/dev/null 2>&1; then
    echo "App is running at http://localhost:8000"
    exit 0
  fi
  sleep 1
done

echo "App did not become ready. Recent logs:" >&2
docker logs --tail 20 "$CONTAINER_NAME" >&2
exit 1
