# Frontend Agent Notes

## Current frontend status

A Next.js App Router frontend in TypeScript, exported as static files and served by the backend.

## Tech stack

- Next.js 16 (App Router)
- React 19
- TypeScript 5
- Tailwind CSS 4
- dnd-kit for drag/drop
- Vitest + Testing Library for unit tests
- Playwright for e2e tests

## Entry points

- src/app/page.tsx handles sign-in and composes the page
- src/lib/useBoard.ts owns board state: loading, ordered saving, chat, and 401/409 handling
- src/lib/api.ts contains all fetches; failures throw ApiError with the HTTP status
- src/lib/kanban.ts contains the data model, sample data for tests, and move logic
- src/components/KanbanBoard.tsx owns drag/drop orchestration

## Existing behavior

- Users must sign in with user/password to see the board, and can log out
- Five fixed columns, each renameable (saved on Enter or when leaving the field)
- Cards can be created, edited, removed (with confirmation), and moved by mouse or keyboard
- Edits show immediately and are saved one request at a time
- The AI chat panel sits above the board; the board is locked while a reply is pending
- An expired session returns to sign-in; a stale save reloads the latest board

## Visual direction

The existing UI already follows the defined project palette and style language.
Preserve established structure and style when adding features.

## Testing commands

- npm run test:unit
- npm run test:e2e (needs Docker; builds and runs the app in a throwaway container)
- npm run test:all

## Implementation rules

1. Keep changes simple and incremental; avoid introducing unnecessary abstractions.
2. Prefer extending existing components over large rewrites.
3. Preserve current drag/drop and column/card behavior.
4. Add tests for each new behavior introduced.
5. Keep frontend concerns separated from backend concerns via a small API client layer.
