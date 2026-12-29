# Backend Agent Notes

## Scope

The backend is a Python FastAPI service that will:
- Serve the app entrypoint at /
- Expose API routes under /api/*
- Own auth/session behavior
- Own persistence and database access
- Own AI integrations via OpenAI

## Current Step 2 status

- FastAPI scaffold exists in backend/app/main.py
- Root serves exported frontend static files when available
- /api/health returns a basic health payload
- Docker image runs this backend with uv-managed dependency installation
- Cookie-based auth endpoints exist: /api/session, /api/login, /api/logout
- DB-backed board endpoints exist: GET /api/board and PUT /api/board
- SQLite schema auto-creates on startup and board is stored as one JSON blob per user
- AI connectivity endpoint exists: GET /api/ai/connectivity (auth required)
- AI model configured: openai/gpt-oss-120b via OPENAI_API_KEY
- AI board-chat endpoint exists: POST /api/ai/board-chat (auth required)
- Board-chat uses structured responses with operations (create/move/edit/delete) and atomic apply+persist

## Design expectations for later parts

1. Keep handlers thin; place business logic in service modules.
2. Keep persistence concerns separated in repository/data modules.
3. Use simple, explicit request/response models.
4. Add pytest unit tests and API integration tests for new backend behavior.
5. Prioritize readable code over abstraction-heavy patterns.