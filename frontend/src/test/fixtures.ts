import type { BoardSummary, User } from "@/lib/api";
import { newCard, type BoardData } from "@/lib/kanban";

export const user: User = {
  id: 1,
  username: "user",
  display_name: "Sam User",
  is_admin: false,
  is_active: true,
  created_at: "2026-12-01T10:00:00.000Z",
};

export const board: BoardData = {
  id: 1,
  name: "My board",
  description: "",
  is_archived: false,
  role: "owner",
  members: [
    { username: "user", display_name: "Sam User", role: "owner" },
    { username: "ann", display_name: "Ann Lee", role: "editor" },
  ],
  version: 1,
  columns: [
    { id: "col-backlog", title: "Backlog", cardIds: ["card-1", "card-2"] },
    { id: "col-discovery", title: "Discovery", cardIds: ["card-3"] },
    {
      id: "col-progress",
      title: "In Progress",
      cardIds: ["card-4", "card-5"],
    },
    { id: "col-review", title: "Review", cardIds: ["card-6"] },
    { id: "col-done", title: "Done", cardIds: ["card-7", "card-8"] },
  ],
  cards: {
    "card-1": newCard(
      "card-1",
      "Align roadmap themes",
      "Draft quarterly themes with impact statements and metrics."
    ),
    "card-2": newCard(
      "card-2",
      "Gather customer signals",
      "Review support tags, sales notes, and churn feedback."
    ),
    "card-3": newCard(
      "card-3",
      "Prototype analytics view",
      "Sketch initial dashboard layout and key drill-downs."
    ),
    "card-4": newCard(
      "card-4",
      "Refine status language",
      "Standardize column labels and tone across the board."
    ),
    "card-5": newCard(
      "card-5",
      "Design card layout",
      "Add hierarchy and spacing for scanning dense lists."
    ),
    "card-6": newCard(
      "card-6",
      "QA micro-interactions",
      "Verify hover, focus, and loading states."
    ),
    "card-7": newCard(
      "card-7",
      "Ship marketing page",
      "Final copy approved and asset pack delivered."
    ),
    "card-8": newCard(
      "card-8",
      "Close onboarding sprint",
      "Document release notes and share internally."
    ),
  },
};

export const summary: BoardSummary = {
  id: 1,
  name: "My board",
  description: "",
  is_archived: false,
  role: "owner",
  owner: "user",
  member_count: 2,
  card_count: 8,
  done_count: 2,
  updated_at: "2026-12-29T10:00:00.000Z",
};
