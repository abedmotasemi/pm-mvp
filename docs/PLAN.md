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

## Part 1: Plan and project documentation

### Checklist
- [ ] Enrich this file with detailed execution steps, tests, and success criteria
- [ ] Create frontend/AGENTS.md to document existing frontend code and conventions
- [ ] Confirm and lock decision log in this plan
- [ ] Obtain user approval before moving into scaffolding work

### Tests
- [ ] Documentation review pass (no conflicting technical decisions across AGENTS.md and docs)

### Success criteria
- [ ] A new contributor can execute Parts 2-10 from this plan without hidden assumptions

## Part 2: Scaffolding (Docker + FastAPI + scripts)

### Checklist
- [ ] Add backend FastAPI app skeleton in backend/
- [ ] Add Dockerfile and dockerignore for single-container local execution
- [ ] Add uv-based Python dependency management in container
- [ ] Add scripts for Mac, Linux, and Windows in scripts/
- [ ] Implement simple hello-world HTML at /
- [ ] Implement health/api endpoint (for example /api/health)
- [ ] Verify container starts and API endpoint responds locally

### Tests
- [ ] Build image test: docker build succeeds
- [ ] Runtime test: container starts and serves /
- [ ] API smoke test: /api/health returns 200 with expected JSON

### Success criteria
- [ ] Running OS scripts starts and stops container reliably
- [ ] Browser shows hello-world page and API call works end-to-end

## Part 3: Serve existing frontend build

### Checklist
- [ ] Add frontend build stage
- [ ] Serve built frontend static output from FastAPI at /
- [ ] Remove temporary hello-world page
- [ ] Ensure frontend assets are correctly routed

### Tests
- [ ] Frontend unit tests pass
- [ ] Frontend integration/e2e tests pass in containerized flow
- [ ] Route smoke tests for / and static asset paths

### Success criteria
- [ ] Existing demo Kanban renders at / in Dockerized app

## Part 4: MVP sign-in and logout

### Checklist
- [ ] Add backend login endpoint validating fixed credentials (user/password)
- [ ] Add secure cookie-based session handling on server
- [ ] Add logout endpoint clearing session cookie
- [ ] Gate board access at / until signed in
- [ ] Add frontend login UI and error handling

### Tests
- [ ] Unit tests for auth validation and session creation/invalidations
- [ ] Integration tests for login success/failure/logout flow
- [ ] E2E tests for redirect/gating behavior

### Success criteria
- [ ] Unauthenticated user cannot access board content
- [ ] Authenticated user can access board and log out cleanly

## Part 5: Database model (one board JSON per user)

Reference: docs/DATABASE_MODEL.md

### Checklist
- [x] Design SQLite schema for users and board storage
- [x] Store board as one JSON blob per user
- [ ] Add migration/init logic to create DB if missing
- [x] Document schema and persistence approach in docs/
- [ ] Obtain user sign-off before backend API implementation

### Tests
- [ ] DB initialization test for first run
- [ ] Serialization/deserialization tests for board JSON
- [ ] Basic CRUD tests on per-user board row

### Success criteria
- [ ] Persisted board survives restart and loads by user identity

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
- [ ] Signed-in users can read/update their persisted board safely

## Part 7: Frontend to backend integration

### Checklist
- [x] Replace in-memory board state with backend-backed fetch/update flow
- [x] Add loading and error states for board sync
- [x] Keep drag/edit UX responsive while persisting updates
- [x] Confirm refresh loads latest persisted board

### Tests
- [x] Frontend unit tests for API client/state behavior
- [ ] Integration tests with mocked API failures
- [ ] E2E tests for persistence across reloads

### Success criteria
- [x] Board changes remain after refresh and container restart

## Part 8: AI connectivity with OpenAI

### Checklist
- [ ] Add backend OpenAI client wrapper using OPENAI_API_KEY
- [ ] Configure model as openai/gpt-oss-120b
- [ ] Add simple connectivity endpoint or internal test path
- [ ] Add retry/timeout handling suitable for MVP

### Tests
- [ ] Connectivity test prompt "2+2" returns expected model response path
- [ ] Error path tests for missing/invalid API key

### Success criteria
- [ ] Backend can perform successful OpenAI call in local Docker environment

## Part 9: Structured board-update AI contract

### Checklist
- [ ] Define strict response schema with:
- [ ] assistant_message: string
- [ ] operations: array of create/move/edit/delete operations
- [ ] support for multiple operations in one response
- [ ] Send board JSON + user message + conversation history to model
- [ ] Validate schema on response before applying changes
- [ ] Apply operations atomically and persist updated board

### Tests
- [ ] Schema validation tests for valid and invalid model outputs
- [ ] Operation-application tests for create/move/edit/delete
- [ ] Multi-operation transaction tests (all-or-nothing behavior)

### Success criteria
- [ ] AI responses can safely update one or more cards with predictable behavior

## Part 10: Sidebar AI chat UX

### Checklist
- [ ] Add sidebar chat panel to frontend
- [ ] Render chat history and submit user prompts
- [ ] Display assistant response text
- [ ] Apply any returned operations and refresh board UI automatically
- [ ] Show clear UI feedback for pending/error states

### Tests
- [ ] Component tests for chat input/output behavior
- [ ] Integration tests for board refresh after AI operations
- [ ] E2E test covering full chat to board-update flow

### Success criteria
- [ ] User can chat with AI and see board updates reflected immediately

## Global done definition

- [ ] All tests (unit, integration, e2e) pass locally
- [ ] Docker start/stop scripts work on Mac/Linux/Windows
- [ ] README/docs updated minimally and accurately
- [ ] No unresolved conflicts between AGENTS.md files and docs