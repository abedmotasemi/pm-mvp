export const PRIORITIES = ["none", "low", "medium", "high"] as const;
export type Priority = (typeof PRIORITIES)[number];

export type Role = "owner" | "editor" | "viewer";

export type ChecklistItem = { id: string; text: string; done: boolean };

export type Card = {
  id: string;
  title: string;
  details: string;
  priority: Priority;
  /** YYYY-MM-DD */
  due_date: string | null;
  labels: string[];
  /** A member's username */
  assignee: string | null;
  checklist: ChecklistItem[];
};

export type Column = {
  id: string;
  title: string;
  cardIds: string[];
};

export type Member = { username: string; display_name: string; role: Role };

/** The part of a board that is saved as one versioned document. */
export type BoardContent = {
  columns: Column[];
  cards: Record<string, Card>;
  version: number;
};

export type BoardData = BoardContent & {
  id: number;
  name: string;
  description: string;
  is_archived: boolean;
  role: Role;
  members: Member[];
};

export const DONE_COLUMN_ID = "col-done";

export const newCard = (id: string, title: string, details: string): Card => ({
  id,
  title,
  details,
  priority: "none",
  due_date: null,
  labels: [],
  assignee: null,
  checklist: [],
});

/** The date in the user's time zone, as YYYY-MM-DD. */
export const toIsoDate = (date: Date) => {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

export const today = () => toIsoDate(new Date());

export const isOverdue = (card: Card, isDone: boolean) =>
  !isDone && card.due_date !== null && card.due_date < today();

export const formatDate = (isoDate: string) =>
  new Date(`${isoDate}T00:00`).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

export type CardFilter = {
  text: string;
  assignee: string;
  priority: string;
  label: string;
  overdueOnly: boolean;
};

export const NO_FILTER: CardFilter = {
  text: "",
  assignee: "",
  priority: "",
  label: "",
  overdueOnly: false,
};

export const matchesFilter = (card: Card, isDone: boolean, filter: CardFilter) => {
  const text = filter.text.trim().toLowerCase();
  return (
    (!text || [card.title, card.details, ...card.labels].join("\n").toLowerCase().includes(text)) &&
    (!filter.assignee || card.assignee === filter.assignee) &&
    (!filter.priority || card.priority === filter.priority) &&
    (!filter.label || card.labels.includes(filter.label)) &&
    (!filter.overdueOnly || isOverdue(card, isDone))
  );
};

const isColumnId = (columns: Column[], id: string) =>
  columns.some((column) => column.id === id);

const findColumnId = (columns: Column[], id: string) => {
  if (isColumnId(columns, id)) {
    return id;
  }
  return columns.find((column) => column.cardIds.includes(id))?.id;
};

export const moveCard = (
  columns: Column[],
  activeId: string,
  overId: string
): Column[] => {
  const activeColumnId = findColumnId(columns, activeId);
  const overColumnId = findColumnId(columns, overId);

  if (!activeColumnId || !overColumnId) {
    return columns;
  }

  const activeColumn = columns.find((column) => column.id === activeColumnId);
  const overColumn = columns.find((column) => column.id === overColumnId);

  if (!activeColumn || !overColumn) {
    return columns;
  }

  const isOverColumn = isColumnId(columns, overId);

  if (activeColumnId === overColumnId) {
    if (isOverColumn) {
      const nextCardIds = activeColumn.cardIds.filter(
        (cardId) => cardId !== activeId
      );
      nextCardIds.push(activeId);
      return columns.map((column) =>
        column.id === activeColumnId
          ? { ...column, cardIds: nextCardIds }
          : column
      );
    }

    const oldIndex = activeColumn.cardIds.indexOf(activeId);
    const newIndex = activeColumn.cardIds.indexOf(overId);

    if (oldIndex === -1 || newIndex === -1 || oldIndex === newIndex) {
      return columns;
    }

    const nextCardIds = [...activeColumn.cardIds];
    nextCardIds.splice(oldIndex, 1);
    nextCardIds.splice(newIndex, 0, activeId);

    return columns.map((column) =>
      column.id === activeColumnId
        ? { ...column, cardIds: nextCardIds }
        : column
    );
  }

  const activeIndex = activeColumn.cardIds.indexOf(activeId);
  if (activeIndex === -1) {
    return columns;
  }

  const nextActiveCardIds = [...activeColumn.cardIds];
  nextActiveCardIds.splice(activeIndex, 1);

  const nextOverCardIds = [...overColumn.cardIds];
  if (isOverColumn) {
    nextOverCardIds.push(activeId);
  } else {
    const overIndex = overColumn.cardIds.indexOf(overId);
    const insertIndex = overIndex === -1 ? nextOverCardIds.length : overIndex;
    nextOverCardIds.splice(insertIndex, 0, activeId);
  }

  return columns.map((column) => {
    if (column.id === activeColumnId) {
      return { ...column, cardIds: nextActiveCardIds };
    }
    if (column.id === overColumnId) {
      return { ...column, cardIds: nextOverCardIds };
    }
    return column;
  });
};

export const createId = (prefix: string) => {
  const randomPart = Math.random().toString(36).slice(2, 8);
  const timePart = Date.now().toString(36);
  return `${prefix}-${randomPart}${timePart}`;
};
