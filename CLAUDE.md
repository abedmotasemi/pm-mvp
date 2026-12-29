# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

The import above holds the business requirements, technical decisions, color scheme and coding standards. `backend/`, `frontend/` and `scripts/` each have their own `AGENTS.md`; read the relevant one before working there. Their status sections, and "Starting Point" above, are partly out of date (the frontend is no longer a standalone demo), so trust the code over them. `docs/PLAN.md` tracks progress by part, including unfinished tests.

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
export PM_DB_PATH=/tmp/pm-test.sqlite3
uv run --no-project --python 3.13 --with-requirements backend/requirements.txt python -m pytest backend/tests
# single test: append ::test_name to a file path, e.g. backend/tests/test_auth.py::test_login_rejects_bad_credentials
```

- `PM_DB_PATH` is required outside Docker. `main.py` calls `init_db()` at import, and the default `/app/data/pm.sqlite3` is not writable on macOS.
- Run from `pm/`, not `backend/`: imports are absolute (`backend.app.*`).

To run only the API, use the same `uv run` prefix with `python -m uvicorn backend.app.main:app --reload`. `/` then shows a "Frontend build not found" fallback.

Frontend (from `frontend/`):

```bash
npm run test:unit
npx vitest run src/lib/kanban.test.ts   # single file; add -t "name" for one test
npm run lint
npm run build                           # static export to out/
```

## Architecture

One container serves everything from one origin. The Next.js app is a static export (`output: "export"`), copied to `/app/frontend_static` and mounted at `/` by FastAPI after the `/api/*` routes. Server-side Next.js features (route handlers, server actions, middleware) are therefore unavailable.

**Board document.** The whole board is one JSON object, `{columns: [{id, title, cardIds}], cards: {id: {id, title, details}}}`, stored as a blob per user in SQLite. Its shape is defined in several places that must change together:
- `frontend/src/lib/kanban.ts` (types)
- `backend/app/main.py` (Pydantic payloads)
- `backend/app/storage.py` (`DEFAULT_BOARD`, seeded on first read)
- `backend/app/ai_client.py` (JSON schema sent to the model)
- `backend/app/board_ops.py` (how operations mutate it)

**User edits.** `frontend/src/app/page.tsx` owns the session and board state. `KanbanBoard` is controlled: it calls `onBoardChange` with a complete new board, which `page.tsx` sets optimistically, sends via `PUT /api/board`, then replaces with the response. A failed save shows an error but does not roll back. Column renames save on every keystroke. All fetches go through `frontend/src/lib/api.ts`.

**AI edits.** `POST /api/ai/board-chat` loads the board from the database, not from the client. The model returns `assistant_message` plus `operations` (create/move/edit/delete), and `apply_operations` applies them all-or-nothing to a deep copy before saving. If an operation is invalid, `main.py` falls back to `_heuristic_operations`, which parses the user's question with keywords and regexes. If that also fails, it returns 200 with an explanatory message and the unchanged board.

**Sessions** live in an in-memory dict (`SESSIONS` in `main.py`), so a backend restart signs everyone out. Boards persist through the `data/` mount.

**AI configuration** comes from `.env`, passed to the container by the start scripts and not loaded by the Python code. `OPENAI_BASE_URL` and `OPENAI_MODEL` override the defaults. If the base URL contains `openrouter.ai`, `OPENROUTER_API_KEY` is preferred over `OPENAI_API_KEY`. Per `docs/PLAN.md`, the default model `openai/gpt-oss-120b` was rejected as an invalid model ID by the default OpenAI endpoint.

## Known issues

- `npm run test:e2e` cannot get past sign-in as configured. Playwright starts `next dev` on port 3000, which has no `/api` backend or proxy. `npm run dev` alone has the same limitation.
- `data/pm.sqlite3` is tracked by git, so using the app locally dirties the working tree.
