# Code Review

- Date: 2026-12-29
- Reviewed: commit `107752c` on `main`, whole repository
- Scope: backend, frontend, tests, Docker, scripts, dependencies, docs. The findings below describe that commit.
- Status: all findings were addressed on 2026-12-29; see Resolution.

## Summary

The structure is sound: a small codebase, clear module boundaries, parameterized SQL, atomic AI operations, and no API keys found in git history. All existing tests pass. They miss several real defects, though, mainly around saving and the AI fallback.

Fix these first:

1. Renaming a column loses letters as you type (H1).
2. Asking the AI "Don't delete card-2" can delete card-2 (H2).
3. Edits made while the AI is replying are silently overwritten (H3).
4. The app listens on the whole network with a published password and your paid API key behind it (H4).

| Priority | Count | Meaning |
|---|---|---|
| High | 5 | Data loss, exposure, or a missing core requirement |
| Medium | 9 | Wrong behavior in realistic cases, or a gap that hides bugs |
| Low | 9 | Cleanup, robustness and polish |

Evidence labels: **Reproduced** means the failure was triggered in a test on throwaway data. **Read** means it was found by reading the code and not triggered.

## High

### H1. Renaming a column loses typed letters
`frontend/src/components/KanbanColumn.tsx:44`, `frontend/src/app/page.tsx:89-96` - Reproduced

Every keystroke sends a full-board `PUT`, and each response replaces the board on screen, wiping out newer typing. With 150 ms of delay, typing "Backlog renamed title" saved "Backlog rnmdtte" and sent 14 requests. The same pattern affects any two quick edits.

**Action**
- Keep the title in local state in `KanbanColumn` and save on blur or Enter.
- In `handleBoardChange`, stop calling `setBoard(savedBoard)`; the server returns what was sent.
- Send saves one at a time, always sending the latest board next, so an older save cannot land last.
- Add a test with a delayed save response.

### H2. The keyword fallback can make changes the user did not ask for
`backend/app/main.py:97-224, 311` - Reproduced

When the model returns an invalid operation, `_heuristic_operations` guesses from substrings in the question and saves the result. With an invalid model reply, "Don't delete card-2" deleted card-2. Other guesses it produced:

| Question | Guess |
|---|---|
| Move card-12 to done | Moves **card-1** to **Backlog** ("card-1" matches inside "card-12", then the longest column match wins) |
| What is the address of the client? | Creates a card ("add" matches inside "address") |
| Remove the word roadmap from card-1 | Moves card-1 to Backlog ("move" matches inside "remove") |

This was written to compensate for a weak model. `gpt-4.1-mini` needed no fallback in the 9 live chat requests tried.

**Action**
- Delete the fallback and its helpers (about 130 lines), and keep the existing "could not safely translate" reply.
- Keep the invalid-operation test, and add one asserting that the board is unchanged for "Don't delete card-2".

### H3. AI replies overwrite edits made while waiting
`backend/app/main.py:286, 341` - Reproduced

The endpoint reads the board, waits for the model (about 2-4 s, and up to about a minute with retries), then writes back the board built from the old copy. A column rename saved during that wait was lost. The UI does not block editing while a reply is pending.

**Action**
- After the model replies, re-read the board and apply the operations to the fresh copy, with the read and write in one `BEGIN IMMEDIATE` transaction.
- In the UI, a chat reply must also not replace unsaved local edits (see H1).
- Longer term, use the unused `board_version` column to reject stale `PUT` requests with 409. This also covers two open tabs.

### H4. The app is reachable from the network with a known password
`scripts/start-mac.sh:21,23`, `start-linux.sh:21,23`, `start-windows.ps1:22,24` - Reproduced from the host

`-p 8000:8000` listens on every network interface, and the app answered on this machine's LAN address. A firewall may block other devices, which was not tested. The password is fixed and shown on the sign-in page, so anyone who can connect can edit the board and spend OpenAI credit. The project is meant to run locally only.

**Action**
- Use `-p 127.0.0.1:8000:8000` in all three start scripts.
- Set a monthly spending limit in the OpenAI dashboard.
- Before any real deployment: hashed passwords, `secure=True` cookies, and login rate limiting.

### H5. Cards cannot be edited by hand
`frontend/src/components/KanbanCard.tsx` - Read

`AGENTS.md` requires cards to be editable. The UI only offers add, move and remove; editing works only through the AI chat.

**Action**
- Add inline editing of title and details to `KanbanCard`, with Save and Cancel, plus unit and browser tests. Do H1 first, as it uses the same save path.

## Medium

### M1. The API accepts inconsistent boards
`backend/app/main.py:45-65` - Reproduced

`PUT /api/board` returned 200 for: a card in two columns, a duplicate card in one column, cards in no column, duplicate column ids, zero columns, and a 2 MB title. Zero columns is unrecoverable from the UI, and columns are meant to be fixed.

**Action**
- In `validate_references`, require each card to appear in exactly one column, and the column ids to match the fixed set.
- Add `max_length` to titles and details.

### M2. Unexpected AI replies cause a 500
`backend/app/ai_client.py:177, 216-218, 313-314` - Reproduced for the chat path

An empty `choices` list or a non-JSON 200 response raises an unhandled `IndexError` or `ValueError`.

**Action**
- Handle both in one shared response parser (see L1) and raise `AIRequestError`, which already maps to 502.

### M3. An expired session looks like a save failure
`frontend/src/app/page.tsx:89-99` - Reproduced

Sessions are in memory, so every server restart signs users out. The open page then only shows "Unable to save changes right now" and never offers sign-in, while further edits are lost.

**Action**
- Have `api.ts` throw a distinct error on 401, and return to the sign-in screen from every call that receives it.
- Optional: store sessions in SQLite so they survive a restart.

### M4. Misleading or stuck error states
`frontend/src/app/page.tsx:64-85, 182` - Reproduced

- Any login failure, including a server error, shows "Invalid credentials".
- If the board fails to load, "Loading board..." stays on screen beside the error, with no retry.
- If logout fails, the sign-in screen appears, but the session is still active after a refresh. The error is also unhandled.
- A failed save leaves the unsaved change on screen (Read).

**Action**
- Show the credentials message only for 401. Replace the loading text with an error and Retry button. Stay signed in if logout fails. Offer a retry for failed saves.

### M5. Known vulnerabilities in dependencies
`frontend/package.json`, `backend/requirements.txt` - Reproduced with `npm audit` and `pip-audit`

- npm: 28 affected packages, 7 of them in the production tree. `next` 16.1.6 is flagged critical, with a fix in 16.5.3.
- Python: `starlette` 0.49.3 (through FastAPI) and `pytest` 8.4.2 have advisories. Clearing all the starlette ones needs 1.3.1 or later.

Practical exposure is lower than it sounds. The site is a static export, so no Next.js server runs in production, and the `vitest` and `vite` issues affect development only. Starlette does run in production. Advisories were not individually assessed.

**Action**
- Upgrade FastAPI to a release that allows starlette 1.3.1 or later, and pytest to 9.0.3 or later.
- Upgrade `next` and `eslint-config-next` together, then run `npm audit fix`. Rerun all tests.

### M6. Databases and test output are tracked in git
`data/pm.sqlite3`, `backend/tests/tmp_test_db.sqlite3`, `frontend/test-results/.last-run.json` - Reproduced

Using the app changes tracked files, switching branches swaps the live board, and board contents are pushed to GitHub. Nothing in the backend references `tmp_test_db.sqlite3`.

**Action**
- `git rm --cached` the first and third files, and delete the second.
- Ignore `data/*.sqlite3*` and `frontend/test-results/`.
- Older copies stay in GitHub history. Rewriting history is only worth it if the board held private data.

### M7. Tests miss the riskiest code
Measured coverage: backend 65%, `ai_client.py` 30%, `page.tsx` 0%, `api.ts` 13%.

The OpenAI schema bug fixed today would not have been caught, since the tests replace the whole client call. Sign-in, saving and error handling have no unit tests.

**Action**
- Test `ai_client.py` with `httpx.MockTransport`: success, 401, 429 with retry, malformed replies.
- Add a test that every schema object lists all its properties as required (an OpenAI strict mode rule).
- Add `page.tsx` tests for sign-in, 401, failed save and delayed save.

### M8. Browser tests cannot run by themselves
`frontend/playwright.config.ts`, `frontend/tests/kanban.spec.ts` - Reproduced

`npm run test:e2e` starts `next dev`, which has no backend, so sign-in fails. The tests pass only when the app container is already on port 3000. They also assume a fresh board, so running them against a real board would modify it and could fail.

**Action**
- Have Playwright start a container with a temporary data folder, and run against that.
- Add tests for persistence after reload and for chat with a mocked AI reply. These are still open in `PLAN.md`.

### M9. A failed build takes the app down
`scripts/start-*` - Read

The scripts remove the running container before building, so a build error leaves nothing running. On Windows, a failed `docker build` does not stop the script, so it can start the old image as if it had succeeded. All three print "App is running" even when the health check fails.

**Action**
- Build first, then replace the container. Exit with an error if the build or health check fails. Test on Windows and Linux.

## Low

| ID | Finding | Action |
|---|---|---|
| L1 | `ai_client.py` has three near-identical request functions and two copies of the retry loop | Extract one `_post` helper and one retry helper |
| L2 | Chat history is sent to the model twice, as messages and inside the JSON payload (Reproduced), and grows without limit | Remove it from `payload_object` and send only the last 10 or so messages |
| L3 | The default model `openai/gpt-oss-120b` does not match the default OpenAI URL, so the app fails without `OPENAI_MODEL` | Default to `gpt-4.1-mini` and update `AGENTS.md`; add a `.env.example` |
| L4 | `SESSIONS` entries never expire on the server; only the cookie has an 8-hour limit | Store an expiry time and check it |
| L5 | Accessibility: no keyboard dragging, no label on the chat box, new chat messages not announced, Remove button nested inside a draggable `role="button"` | Add `KeyboardSensor`, an `aria-label`, `aria-live="polite"` and a separate drag handle |
| L6 | Remove overflows cards at about 1100px wide (Reproduced); removing a card has no confirmation or undo | Allow the text to shrink (`min-w-0`, `break-words`); add a simple confirmation |
| L7 | The container runs as root and includes the tests and pytest | Add a non-root user, split dev requirements, exclude tests in `.dockerignore`. Check that `data/` stays writable on Linux |
| L8 | `tsc` fails on test files because Vitest globals are not typed; SQLite connections are never explicitly closed; `init_db()` runs on import and on every query | Add `vitest/globals` types; use `contextlib.closing`; run `init_db()` once in a FastAPI lifespan handler |
| L9 | Docs are out of date: `AGENTS.md` and `frontend/AGENTS.md` still describe a frontend-only demo, `PLAN.md` still says the AI call fails, and `AIChatSidebar` is no longer a sidebar | Update the docs; rename the component to `AIChat` |

## Action plan

| Step | Work | Items |
|---|---|---|
| 1 | Stop data loss: reliable saves, remove the fallback, re-read before AI writes | H1, H2, H3 |
| 2 | Close exposure: local-only port, untrack databases | H4, M6 |
| 3 | Validation and error handling | M1, M2, M3, M4 |
| 4 | Add card editing | H5 |
| 5 | Upgrade dependencies | M5 |
| 6 | Tests and scripts | M7, M8, M9 |
| 7 | Cleanup | L1-L9 |

Add a regression test with each fix. Steps 1 and 2 are small and remove most of the risk.

## What was checked

- Read all application source, tests, scripts, Docker files and docs.
- Ran backend tests (23 passed) and frontend unit tests with coverage. Lint and the 4 browser tests passed earlier the same day on the same code.
- Reproduced defects through the API and in Chromium, using temporary databases and mocked AI replies.
- Ran `npm audit` and `pip-audit`, and searched git history for OpenAI, OpenRouter and Google style keys (none found; `.env` was never committed).

Not checked: Windows and Linux scripts, access from another device on the network, load, and AI answer quality beyond the earlier live requests.

## Resolution

File paths and line numbers above refer to the reviewed commit. The backend has since been split into `app/api/`, `app/ai/`, `schemas.py` and `sessions.py`.

All findings were addressed on 2026-12-29. Points where the fix differs from the proposed action, or where work remains:

- H3: writes re-read the board in one transaction, and `version` was added now, not later. The board is also locked in the UI while an AI reply is pending.
- H4: the port is now local only. **Still to do by the owner:** set a spending limit in the OpenAI dashboard. Hashed passwords, secure cookies and rate limiting remain prerequisites for any real deployment.
- M3: sessions stay in memory, so a restart still signs users out, now with a clear message.
- M5: `npm audit` reports 0 vulnerabilities; this needed Vitest 4.
- M6: databases are untracked, but older copies remain in git history.
- M9: the Windows script was only run in PowerShell with a stand-in for Docker, and the Linux script only on a Mac.
- L5: cards can still be dragged by any part with a mouse; the Move button is the keyboard handle.
- L7: on Linux, a database created by an earlier version may be owned by root and need `sudo chown` once.
