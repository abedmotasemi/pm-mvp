import { DONE_COLUMN_ID, isOverdue, type BoardData } from "@/lib/kanban";

const cardsWithColumn = (board: BoardData) =>
  board.columns.flatMap((column) =>
    column.cardIds.map((id) => ({
      card: board.cards[id],
      column,
      isDone: column.id === DONE_COLUMN_ID,
    }))
  );

/** Open, overdue and done cards per person, in the order of the member list. */
export const workload = (board: BoardData) => {
  const cards = cardsWithColumn(board);
  return [
    ...board.members.map((member) => ({ username: member.username, name: member.display_name })),
    { username: null, name: "Unassigned" },
  ].map(({ username, name }) => {
    const own = cards.filter(({ card }) => card.assignee === username);
    return {
      name,
      open: own.filter(({ isDone }) => !isDone).length,
      overdue: own.filter(({ card, isDone }) => isOverdue(card, isDone)).length,
      done: own.filter(({ isDone }) => isDone).length,
    };
  });
};

const csvCell = (value: string) => {
  // Spreadsheets would run text that starts like a formula.
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
};

export const boardToCsv = (board: BoardData) =>
  [
    ["Title", "Details", "Column", "Priority", "Due date", "Assignee", "Labels", "Steps done"],
    ...cardsWithColumn(board).map(({ card, column }) => [
      card.title,
      card.details,
      column.title,
      card.priority,
      card.due_date ?? "",
      card.assignee ?? "",
      card.labels.join(", "),
      card.checklist.length > 0
        ? `${card.checklist.filter((item) => item.done).length} of ${card.checklist.length}`
        : "",
    ]),
  ]
    .map((row) => row.map(csvCell).join(","))
    .join("\r\n");
