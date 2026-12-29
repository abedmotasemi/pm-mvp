# Backend Agent Notes

## Scope

The backend is a Python FastAPI service that:
- Serves the exported frontend at /
- Exposes API routes under /api/*
- Owns sessions, persistence and AI calls

## Modules

- app/main.py: routes, request models and validation, in-memory sessions with an 8-hour expiry
- app/storage.py: SQLite access; all board writes go through update_board, which is atomic and versioned
- app/board_ops.py: applies AI operations (create/move/edit/delete) to a board
- app/ai_client.py: chat completions with retries, and the strict response schema

## Routes

- /api/health, /api/session, /api/login, /api/logout
- GET and PUT /api/board (PUT needs the current version, and returns 409 if it is stale)
- GET /api/ai/connectivity (makes a real model call)
- POST /api/ai/board-chat

## Design expectations

1. Keep handlers thin; place business logic in service modules.
2. Keep persistence concerns separated in repository/data modules.
3. Use simple, explicit request/response models.
4. Add pytest unit tests and API integration tests for new backend behavior.
5. Prioritize readable code over abstraction-heavy patterns.
