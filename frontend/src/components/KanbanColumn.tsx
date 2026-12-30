import clsx from "clsx";
import { useDroppable } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { DONE_COLUMN_ID, type Card, type Column, type Member } from "@/lib/kanban";
import { KanbanCard } from "@/components/KanbanCard";
import { NewCardForm } from "@/components/NewCardForm";

type KanbanColumnProps = {
  column: Column;
  /** The cards to show, which a filter can reduce. */
  cards: Card[];
  members: Member[];
  isReadOnly: boolean;
  onRename: (columnId: string, title: string) => void;
  onAddCard: (columnId: string, title: string, details: string) => void;
  onOpenCard: (cardId: string) => void;
  onDeleteCard: (cardId: string) => void;
};

export const KanbanColumn = ({
  column,
  cards,
  members,
  isReadOnly,
  onRename,
  onAddCard,
  onOpenCard,
  onDeleteCard,
}: KanbanColumnProps) => {
  const { setNodeRef, isOver } = useDroppable({ id: column.id });
  const total = column.cardIds.length;

  const commitTitle = (input: HTMLInputElement) => {
    const title = input.value.trim();
    if (title && title !== column.title) {
      onRename(column.id, title);
    } else {
      input.value = column.title;
    }
  };

  return (
    <section
      ref={setNodeRef}
      className={clsx(
        "flex min-h-[420px] min-w-0 flex-col rounded-3xl border border-[var(--stroke)] bg-[var(--surface-strong)] p-4 shadow-[var(--shadow)] transition",
        isOver && "ring-2 ring-[var(--accent-yellow)]"
      )}
      data-testid={`column-${column.id}`}
    >
      <div className="flex items-center gap-3">
        <div className="h-2 w-10 rounded-full bg-[var(--accent-yellow)]" />
        <span className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--gray-text)]">
          {cards.length < total ? `${cards.length} of ${total}` : total} cards
        </span>
      </div>
      <input
        key={column.title}
        defaultValue={column.title}
        maxLength={100}
        readOnly={isReadOnly}
        onBlur={(event) => commitTitle(event.currentTarget)}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.currentTarget.value = column.title;
          }
          if (event.key === "Enter" || event.key === "Escape") {
            event.currentTarget.blur();
          }
        }}
        className="mt-3 w-full bg-transparent font-display text-lg font-semibold text-[var(--navy-dark)] outline-none"
        aria-label="Column title"
      />
      <div className="mt-4 flex flex-1 flex-col gap-3">
        <SortableContext
          items={cards.map((card) => card.id)}
          strategy={verticalListSortingStrategy}
        >
          {cards.map((card) => (
            <KanbanCard
              key={card.id}
              card={card}
              isDone={column.id === DONE_COLUMN_ID}
              isReadOnly={isReadOnly}
              assigneeName={
                members.find((member) => member.username === card.assignee)?.display_name
              }
              onOpen={onOpenCard}
              onDelete={onDeleteCard}
            />
          ))}
        </SortableContext>
        {cards.length === 0 && (
          <div className="flex flex-1 items-center justify-center rounded-2xl border border-dashed border-[var(--stroke)] px-3 py-6 text-center text-xs font-semibold uppercase tracking-[0.2em] text-[var(--gray-text)]">
            {total > 0 ? "No matching cards" : isReadOnly ? "No cards" : "Drop a card here"}
          </div>
        )}
      </div>
      {isReadOnly ? null : (
        <NewCardForm onAdd={(title, details) => onAddCard(column.id, title, details)} />
      )}
    </section>
  );
};
