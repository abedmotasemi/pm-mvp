import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import clsx from "clsx";
import type { Card } from "@/lib/kanban";
import { CardBadges } from "@/components/CardBadges";

type KanbanCardProps = {
  card: Card;
  isDone: boolean;
  isReadOnly: boolean;
  assigneeName?: string;
  onOpen: (cardId: string) => void;
  onDelete: (cardId: string) => void;
};

const actionClass =
  "rounded-full border border-transparent px-2 py-1 text-xs font-semibold text-[var(--gray-text)] transition hover:border-[var(--stroke)] hover:text-[var(--navy-dark)]";

export const KanbanCard = ({
  card,
  isDone,
  isReadOnly,
  assigneeName,
  onOpen,
  onDelete,
}: KanbanCardProps) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: card.id, disabled: isReadOnly });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const handleDelete = () => {
    if (window.confirm(`Remove "${card.title}"? This cannot be undone.`)) {
      onDelete(card.id);
    }
  };

  // The whole card can be dragged with a pointer. The Move button is the
  // keyboard handle, which keeps the other buttons usable from the keyboard.
  return (
    <article
      ref={setNodeRef}
      style={style}
      className={clsx(
        "rounded-2xl border border-transparent bg-white px-4 py-4 shadow-[0_12px_24px_rgba(3,33,71,0.08)]",
        "transition-all duration-150",
        isDragging && "opacity-60 shadow-[0_18px_32px_rgba(3,33,71,0.16)]"
      )}
      {...listeners}
      data-testid={`card-${card.id}`}
    >
      <h3 className="break-words font-display text-base font-semibold text-[var(--navy-dark)]">
        {card.title}
      </h3>
      {card.details ? (
        <p className="mt-2 line-clamp-3 break-words text-sm leading-6 text-[var(--gray-text)]">
          {card.details}
        </p>
      ) : null}
      <CardBadges card={card} isDone={isDone} assigneeName={assigneeName} />
      <div className="-ml-2 mt-2 flex flex-wrap">
        {isReadOnly ? null : (
          <button
            type="button"
            ref={setActivatorNodeRef}
            {...attributes}
            className={clsx(actionClass, "cursor-grab")}
            aria-label={`Move ${card.title}`}
          >
            Move
          </button>
        )}
        <button
          type="button"
          onClick={() => onOpen(card.id)}
          className={actionClass}
          aria-label={`${isReadOnly ? "Open" : "Edit"} ${card.title}`}
        >
          {isReadOnly ? "Open" : "Edit"}
        </button>
        {isReadOnly ? null : (
          <button
            type="button"
            onClick={handleDelete}
            className={actionClass}
            aria-label={`Delete ${card.title}`}
          >
            Remove
          </button>
        )}
      </div>
    </article>
  );
};
