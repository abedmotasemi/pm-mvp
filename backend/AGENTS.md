# Backend Agent Notes

## Scope

The backend is a Python FastAPI service that:
- Serves the exported frontend at /
- Exposes API routes under /api/*
- Owns sessions, persistence and AI calls

## Modules

- app/main.py: creates the app, registers routers, and serves the frontend
- app/api/: one thin router per area (auth, users, boards, ai)
- app/schemas.py: request and response models, and the board validation rules
- app/sessions.py: the session cookie; routes take CurrentUser or AdminUser
- app/errors.py: errors that become a 4xx response
- app/security.py: password hashing
- app/login_limit.py: blocks a username for 15 minutes after 10 failed sign-ins
- app/board_content.py: the fixed columns, card defaults and the sample board
- app/board_diff.py: describes board changes for the activity log
- app/storage/db.py: SQLite connections and migrations
- app/storage/users.py: accounts and sessions
- app/storage/boards.py: boards, members, comments and activity, with all role checks
- app/ai/: chat, the operations it applies, and the model client

## Routes

- /api/health, /api/session, /api/register, /api/login, /api/logout
- PATCH /api/account, POST /api/account/password
- GET, POST /api/users and PATCH /api/users/{username} (administrators only)
- GET, POST /api/boards
- GET, PUT, PATCH, DELETE /api/boards/{id} (PUT saves the cards and needs the current version, or returns 409; PATCH changes the name, description or archived state)
- PUT, DELETE /api/boards/{id}/members/{username}
- POST /api/boards/{id}/copy (a private copy of the cards)
- PUT /api/boards/{id}/owner (transfers ownership)
- GET /api/boards/{id}/activity
- GET, POST /api/boards/{id}/cards/{card_id}/comments and DELETE /api/boards/{id}/comments/{id}
- POST /api/boards/{id}/chat
- GET /api/tasks (cards assigned to the user) and GET /api/search?q=
- GET /api/ai/connectivity (makes a real model call)

Roles: viewers read; editors also change cards, comment and use the AI; the owner also manages settings, members and deletion.

## Design expectations

1. Keep handlers thin; place business logic in service modules.
2. Keep persistence concerns separated in repository/data modules.
3. Use simple, explicit request/response models.
4. Add pytest unit tests and API integration tests for new backend behavior.
5. Prioritize readable code over abstraction-heavy patterns.
