# Project Plan

This plan reflects approved decisions:
- AI provider: OpenAI (not OpenRouter)
- Temporary hello-world page in Part 2 before wiring the real frontend
- Auth: cookie-based server session
- Database: one board JSON blob per user
- Testing: backend pytest unit tests plus integration/API tests
- Scripts: direct Docker CLI usage per OS scripts
- Add frontend AGENTS.md in Part 1
- Structured output includes explicit operations (create, move, edit, delete), with support for multiple updates per response

Parts 1-10 describe the MVP. Part 11 replaced some of its decisions, such as the board routes and one board per user.

Additional implementation decisions now in effect:
- SQLite runs at /app/data/pm.sqlite3 in-container.
- Start scripts mount local data/ into /app/data for persistence across container restarts.
- Start scripts perform readiness polling against /api/health before reporting app ready.
- Frontend board state is backend-backed (load after sign-in, save on board changes).

## Part 1: Plan and project documentation

### Checklist
- [x] Enrich this file with detailed execution steps, tests, and success criteria
- [x] Create frontend/AGENTS.md to document existing frontend code and conventions
- [x] Confirm and lock decision log in this plan
- [x] Obtain user approval before moving into scaffolding work

### Tests
- [x] Documentation review pass (no conflicting technical decisions across AGENTS.md and docs)

### Success criteria
- [x] A new contributor can execute Parts 2-10 from this plan without hidden assumptions

## Part 2: Scaffolding (Docker + FastAPI + scripts)

### Checklist
- [x] Add backend FastAPI app skeleton in backend/
- [x] Add Dockerfile and dockerignore for single-container local execution
- [x] Add uv-based Python dependency management in container
- [x] Add scripts for Mac, Linux, and Windows in scripts/
- [x] Implement simple hello-world HTML at /
- [x] Implement health/api endpoint (for example /api/health)
- [x] Verify container starts and API endpoint responds locally

### Tests
- [x] Build image test: docker build succeeds
- [x] Runtime test: container starts and serves /
- [x] API smoke test: /api/health returns 200 with expected JSON

### Success criteria
- [x] Running OS scripts starts and stops container reliably
- [x] Browser shows hello-world page and API call works end-to-end

## Part 3: Serve existing frontend build

### Checklist
- [x] Add frontend build stage
- [x] Serve built frontend static output from FastAPI at /
- [x] Remove temporary hello-world page
- [x] Ensure frontend assets are correctly routed

### Tests
- [x] Frontend unit tests pass
- [x] Frontend integration/e2e tests pass in containerized flow
- [x] Route smoke tests for / and static asset paths

### Success criteria
- [x] Existing demo Kanban renders at / in Dockerized app

## Part 4: MVP sign-in and logout

### Checklist
- [x] Add backend login endpoint validating fixed credentials (user/password)
- [x] Add secure cookie-based session handling on server
- [x] Add logout endpoint clearing session cookie
- [x] Gate board access at / until signed in
- [x] Add frontend login UI and error handling

### Tests
- [x] Unit tests for auth validation and session creation/invalidations
- [x] Integration tests for login success/failure/logout flow
- [x] E2E tests for redirect/gating behavior

### Success criteria
- [x] Unauthenticated user cannot access board content
- [x] Authenticated user can access board and log out cleanly

## Part 5: Database model (one board JSON per user)

Reference: docs/DATABASE_MODEL.md

### Checklist
- [x] Design SQLite schema for users and board storage
- [x] Store board as one JSON blob per user
- [x] Add migration/init logic to create DB if missing
- [x] Document schema and persistence approach in docs/
- [x] Obtain user sign-off before backend API implementation

### Tests
- [x] DB initialization test for first run
- [x] Serialization/deserialization tests for board JSON
- [x] Basic CRUD tests on per-user board row

### Success criteria
- [x] Persisted board survives restart and loads by user identity

## Part 6: Backend board APIs

### Checklist
- [x] Implement read board endpoint for signed-in user
- [x] Implement update board endpoint for signed-in user
- [x] Validate payload shape and reject malformed board updates
- [x] Ensure DB file auto-creates if not present

### Tests
- [x] Pytest unit tests for service/repository logic
- [x] Integration/API tests using FastAPI test client and SQLite
- [x] Auth-required tests for all board endpoints

### Success criteria
- [x] Signed-in users can read/update their persisted board safely

## Part 7: Frontend to backend integration

### Checklist
- [x] Replace in-memory board state with backend-backed fetch/update flow
- [x] Add loading and error states for board sync
- [x] Keep drag/edit UX responsive while persisting updates
- [x] Confirm refresh loads latest persisted board

### Tests
- [x] Frontend unit tests for API client/state behavior
- [x] Integration tests with mocked API failures
- [x] E2E tests for persistence across reloads

### Success criteria
- [x] Board changes remain after refresh and container restart

## Part 8: AI connectivity with OpenAI

### Checklist
- [x] Add backend OpenAI client wrapper using OPENAI_API_KEY
- [x] Configure model (default gpt-4.1-mini)
- [x] Add simple connectivity endpoint or internal test path
- [x] Add retry/timeout handling suitable for MVP

### Tests
- [x] Connectivity test prompt "2+2" returns expected model response path
- [x] Error path tests for missing/invalid API key

Current runtime note:
- The app uses the OpenAI API with gpt-4.1-mini by default. Override with OPENAI_MODEL and OPENAI_BASE_URL.

### Success criteria
- [x] Backend can perform successful OpenAI call in local Docker environment

## Part 9: Structured board-update AI contract

### Checklist
- [x] Define strict response schema with:
- [x] assistant_message: string
- [x] operations: array of create/move/edit/delete operations
- [x] support for multiple operations in one response
- [x] Send board JSON + user message + conversation history to model
- [x] Validate schema on response before applying changes
- [x] Apply operations atomically and persist updated board

### Tests
- [x] Schema validation tests for valid and invalid model outputs
- [x] Operation-application tests for create/move/edit/delete
- [x] Multi-operation transaction tests (all-or-nothing behavior)

### Success criteria
- [x] AI responses can safely update one or more cards with predictable behavior

## Part 10: AI chat UX

### Checklist
- [x] Add chat panel to frontend (above the board)
- [x] Render chat history and submit user prompts
- [x] Display assistant response text
- [x] Apply any returned operations and refresh board UI automatically
- [x] Show clear UI feedback for pending/error states

### Tests
- [x] Component tests for chat input/output behavior
- [x] Integration tests for board refresh after AI operations
- [x] E2E test covering full chat to board-update flow

### Success criteria
- [x] User can chat with AI and see board updates reflected immediately

## Part 11: Accounts, multiple boards and richer cards

### Checklist
- [x] Migrate existing databases, keeping the stored board
- [x] Accounts: registration, hashed passwords, stored sessions, profile and password changes
- [x] User management for administrators
- [x] Multiple boards per user, with archive and delete
- [x] Sharing with editor and viewer roles
- [x] Card priority, due date, labels, assignee and checklist, also available to the AI
- [x] Comments, activity log, filters and "My work"
- [x] Ownership transfer, board copies and search across boards
- [x] Live refresh, and merging of simultaneous edits
- [x] Calendar, report and CSV export
- [x] Sign-in attempt limit, and a switch to turn off registration

### Tests
- [x] Backend API and migration tests
- [x] Frontend tests with coverage thresholds
- [x] Browser tests, including two users sharing a board, and accessibility on desktop and phone

## Global done definition

- [x] All tests (unit, integration, e2e) pass locally
- [ ] Docker start/stop scripts work on Mac/Linux/Windows (Mac verified; Linux and Windows not yet run on those systems)
- [x] README/docs updated minimally and accurately
- [x] No unresolved conflicts between AGENTS.md files and docs