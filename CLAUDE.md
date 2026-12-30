# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

The import above holds the business requirements, technical decisions, color scheme and coding standards. `backend/`, `frontend/` and `scripts/` each have their own `AGENTS.md`; read the relevant one before working there. `docs/PLAN.md` tracks progress by part, and `docs/code_review.md` is a past review: its findings are fixed and cite old file paths, so read its Resolution section for what remains.

## Commands

Run from this directory (`pm/`) unless noted.

Full app in Docker, at http://localhost:8000 (the first administrator is `user` / `password`):

```bash
./scripts/start-mac.sh   # rebuilds the image and replaces the container; also -linux.sh, -windows.ps1
./scripts/stop-mac.sh
```

There is no hot reload: rerun the start script to see any code change in the app.

Backend tests (there is no local venv; uv supplies the dependencies):

```bash
uv run --no-project --python 3.13 --with-requirements backend/requirements-dev.txt python -m pytest backend/tests
# single test: append ::test_name to a file path, e.g. backend/tests/test_auth.py::test_login_rejects_bad_credentials
```

Run from `pm/`, not `backend/`: imports are absolute (`backend.app.*`).

Add `--cov=backend/app --cov-branch --cov-report=term-missing` for coverage.

To run only the API, use the same `uv run` prefix with `python -m uvicorn backend.app.main:app --reload`, and set `PM_DB_PATH` to a writable file, since the default `/app/data/pm.sqlite3` exists only in Docker. To serve the UI too, run `npm run build` and set `PM_STATIC_DIR=frontend/out`; otherwise `/` shows a "Frontend build not found" fallback.

Frontend (from `frontend/`; run `npm ci` first in a fresh clone, and `npx playwright install chromium` before the browser tests):

```bash
npm run test:unit
npx vitest run src/lib/kanban.test.ts   # single file; add -t "name" for one test
npm run test:coverage                   # fails below the thresholds in vitest.config.ts
npm run test:e2e                        # needs Docker; uses a throwaway container on port 3100
npm run lint
npm run build                           # static export to out/
```

`npm run dev` has no `/api` backend or proxy, so it cannot get past sign-in.

### Test conventions

- No test calls a real model. API tests monkeypatch `openai_client`, client tests use `httpx.MockTransport`, and browser tests intercept `/api/boards/*/chat`.
- `backend/tests/conftest.py` gives every test a new database and cheap password hashing. Use its `client` (signed in as the administrator), `register("name")` (a client for a new account) and `board` fixtures.
- Frontend tests that need the API import `@/test/server`, a fake backend whose handlers each test can replace. Importing it installs its `beforeEach`.
- Every browser test registers its own account, because they share one container.

## Architecture

One container serves everything from one origin. The Next.js app is a static export (`output: "export"`), copied to `/app/frontend_static` and mounted at `/` by FastAPI after the `/api/*` routes. Server-side Next.js features (route handlers, server actions, middleware) are therefore unavailable. It is a single page: views are chosen by the URL hash (`frontend/src/lib/useRoute.ts`), including the open card (`#/boards/3/card-1`).

**Board document.** The columns and cards of a board are one JSON object, `{columns: [{id, title, cardIds}], cards: {id: {...}}}`, stored as a blob in `boards.board_json`. Everything else (name, members, comments, activity) is in ordinary tables. `GET /api/boards/{id}` merges them; `PUT` takes only `version`, `columns` and `cards`. The shape of a card is defined in several places that must change together:
- `frontend/src/lib/kanban.ts` (types and `newCard`)
- `backend/app/schemas.py` (`CardPayload`, and `CardFields` for the AI)
- `backend/app/board_content.py` (`CARD_DEFAULTS`)
- `backend/app/ai/client.py` (`RESPONSE_SCHEMA`; OpenAI strict mode needs every property listed as required, so unused ones are nullable)
- `backend/app/ai/operations.py` (`EDITABLE_FIELDS`)

**Migrations** are the `MIGRATIONS` list in `backend/app/storage/db.py`, run at startup in one transaction. Append to it and never edit an entry that has been released. A new card field needs a migration that adds it to stored cards. The column ids are fixed in `board_content.py`; changing them makes every stored board fail validation on its next save.

**Backend layout.** `main.py` only wires the app together. Routers in `api/` stay thin and take `CurrentUser` or `AdminUser` to require sign-in. All SQL is in `storage/`. Functions in `storage/boards.py` take the id of the user who is asking and check their role inside the same transaction, so authorization cannot be forgotten in a router; a board the user is not a member of is a 404. Raise an `AppError` subclass (`errors.py`) for a 4xx reply. Any `AIError` becomes a 500 (missing key) or 502 (provider problem).

**User edits.** `frontend/src/lib/useBoard.ts` owns board state. `KanbanBoard` is controlled: it calls `onBoardChange` with a complete new board, which shows immediately and is saved with `PUT /api/boards/{id}`, one request at a time and always sending the newest board. Only `version` is taken from save responses, so a slow reply cannot overwrite newer edits. On a 409 (stale version), `merge.ts` applies the user's changes since the last saved version to the newer board and saves again; any other failure keeps the edit for a retry. The board also refreshes every 15 seconds and when the window regains focus, unless there are unsaved edits. The card dialog therefore saves only the fields the user changed. A 401 from any request returns to sign-in, through `onSessionExpired` in `api.ts`.

**AI edits.** `POST /api/boards/{id}/chat` sends the stored board and its members to the model, which returns `assistant_message` plus `operations` (create/move/edit/delete). These are applied all-or-nothing inside `update_content`, to the board as it is after the model replies. Invalid operations change nothing and return 200 with an explanation. The client saves pending edits before sending a message, and locks the board until the reply arrives.

**Activity** is not logged by the client: `board_diff.py` compares the board before and after each content change.

**Sessions** are rows in SQLite holding a hash of the cookie, with an 8-hour expiry, so they survive a restart. Changing a password or deactivating a user deletes that user's sessions.

**AI configuration** comes from `.env`, passed to the container by the start scripts and not loaded by the Python code. `OPENAI_BASE_URL` and `OPENAI_MODEL` override the defaults and are read once, at import. If the base URL contains `openrouter.ai`, `OPENROUTER_API_KEY` is preferred over `OPENAI_API_KEY`.
