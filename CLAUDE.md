# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

The import above holds the business requirements, technical decisions, color scheme and coding standards. `backend/`, `frontend/` and `scripts/` each have their own `AGENTS.md`; read the relevant one before working there. `docs/PLAN.md` tracks progress by part, and `docs/code_review.md` records known limitations.

## Commands

Run from this directory (`pm/`) unless noted.

Full app in Docker, at http://localhost:8000 (sign in with `user` / `password`):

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

To run only the API, use the same `uv run` prefix with `python -m uvicorn backend.app.main:app --reload`, and set `PM_DB_PATH` to a writable file, since the default `/app/data/pm.sqlite3` exists only in Docker. `/` then shows a "Frontend build not found" fallback.

Frontend (from `frontend/`):

```bash
npm run test:unit
npx vitest run src/lib/kanban.test.ts   # single file; add -t "name" for one test
npm run test:e2e                        # needs Docker; uses a throwaway container on port 3100
npm run lint
npm run build                           # static export to out/
```

`npm run dev` has no `/api` backend or proxy, so it cannot get past sign-in.

## Architecture

One container serves everything from one origin. The Next.js app is a static export (`output: "export"`), copied to `/app/frontend_static` and mounted at `/` by FastAPI after the `/api/*` routes. Server-side Next.js features (route handlers, server actions, middleware) are therefore unavailable.

**Board document.** The whole board is one JSON object, `{columns: [{id, title, cardIds}], cards: {id: {id, title, details}}}`, stored as a blob per user in SQLite. The API adds `version`, which is stored in its own column. Its shape is defined in several places that must change together:
- `frontend/src/lib/kanban.ts` (types)
- `backend/app/schemas.py` (Pydantic payloads, which also enforce the fixed columns and one column per card)
- `backend/app/storage.py` (`DEFAULT_BOARD`, seeded on first read)
- `backend/app/ai/client.py` (`RESPONSE_SCHEMA`; OpenAI strict mode needs every property listed as required, so unused ones are nullable)
- `backend/app/ai/operations.py` (how operations mutate it)

**Backend layout.** `main.py` only wires the app together. Routers in `api/` stay thin and take `CurrentUser` to require sign-in. AI logic lives in `ai/`: any `AIError` raised there becomes a 500 (missing key) or 502 (provider problem) through one exception handler.

**User edits.** `frontend/src/lib/useBoard.ts` owns board state. `KanbanBoard` is controlled: it calls `onBoardChange` with a complete new board, which shows immediately and is saved with `PUT /api/board`, one request at a time and always sending the newest board. Only `version` is taken from save responses, so a slow reply cannot overwrite newer edits. A 409 (stale version) reloads the board, and a 401 returns to sign-in.

**AI edits.** `POST /api/ai/board-chat` sends the stored board to the model, which returns `assistant_message` plus `operations` (create/move/edit/delete). These are applied all-or-nothing inside `update_board`, to the board as it is after the model replies. Invalid operations change nothing and return 200 with an explanation. The client saves pending edits before sending a message, and locks the board until the reply arrives.

**Sessions** live in an in-memory dict (`SESSIONS` in `backend/app/sessions.py`), with an 8-hour expiry, so a backend restart signs everyone out. Boards persist through the `data/` mount.

**AI configuration** comes from `.env`, passed to the container by the start scripts and not loaded by the Python code. `OPENAI_BASE_URL` and `OPENAI_MODEL` override the defaults. If the base URL contains `openrouter.ai`, `OPENROUTER_API_KEY` is preferred over `OPENAI_API_KEY`.
