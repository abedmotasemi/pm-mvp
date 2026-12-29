# Frontend Agent Notes

## Current frontend status

This frontend is an existing MVP demo built with Next.js App Router and TypeScript.
It currently runs fully client-side with in-memory board data and no backend integration.

## Tech stack

- Next.js 16 (App Router)
- React 19
- TypeScript 5
- Tailwind CSS 4
- dnd-kit for drag/drop
- Vitest + Testing Library for unit tests
- Playwright for e2e tests

## Entry points

- src/app/page.tsx renders KanbanBoard
- src/components/KanbanBoard.tsx owns board state and drag/drop orchestration
- src/lib/kanban.ts contains data model, initialData, and move logic

## Existing behavior

- Single board rendered at /
- Session gate is checked at /api/session before board is shown
- Users must sign in with user/password to see the board
- Users can log out via /api/logout
- Board is loaded from backend via /api/board after sign-in
- Board updates are persisted with PUT /api/board on user changes
- AI sidebar chat is available and calls POST /api/ai/board-chat
- AI responses can update board state and refresh UI automatically
- Fixed five columns, each renameable
- Cards can be created, deleted, and moved across columns
- Board state persists across refresh and container restart

## Visual direction

The existing UI already follows the defined project palette and style language.
Preserve established structure and style when adding auth/API/AI features.

## Testing commands

- npm run test:unit
- npm run test:e2e
- npm run test:all

## Frontend implementation rules for upcoming parts

1. Keep changes simple and incremental; avoid introducing unnecessary abstractions.
2. Prefer extending existing components over large rewrites.
3. Preserve current drag/drop and column/card behavior while integrating backend persistence.
4. Add tests for each new behavior introduced (auth, API integration, AI sidebar).
5. Keep frontend concerns separated from backend concerns via a small API client layer.
