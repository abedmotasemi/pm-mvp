import { useState, type FormEvent } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import clsx from "clsx";
import type { Card } from "@/lib/kanban";

type KanbanCardProps = {
  card: Card;
  onEdit: (cardId: string, title: string, details: string) => void;
  onDelete: (cardId: string) => void;
};

const actionClass =
  "rounded-full border border-transparent px-2 py-1 text-xs font-semibold text-[var(--gray-text)] transition hover:border-[var(--stroke)] hover:text-[var(--navy-dark)]";

export const KanbanCard = ({ card, onEdit, onDelete }: KanbanCardProps) => {
  const [draft, setDraft] = useState<{ title: string; details: string } | null>(null);
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: card.id, disabled: draft !== null });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!draft?.title.trim()) {
      return;
    }
    onEdit(card.id, draft.title.trim(), draft.details.trim());
    setDraft(null);
  };

  const handleDelete = () => {
    if (window.confirm(`Remove "${card.title}"? This cannot be undone.`)) {
      onDelete(card.id);
    }
  };

  // The whole card can be dragged with a pointer. The Move button is the
  // keyboard handle, which keeps Edit and Remove usable from the keyboard.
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
      {draft ? (
        <form onSubmit={handleSubmit} className="space-y-3">
          <input
            value={draft.title}
            onChange={(event) => setDraft({ ...draft, title: event.target.value })}
            aria-label="Edit title"
            maxLength={200}
            required
            autoFocus
            className="w-full rounded-xl border border-[var(--stroke)] px-3 py-2 text-sm font-medium text-[var(--navy-dark)] outline-none focus:border-[var(--primary-blue)]"
          />
          <textarea
            value={draft.details}
            onChange={(event) => setDraft({ ...draft, details: event.target.value })}
            aria-label="Edit details"
            maxLength={5000}
            rows={4}
            className="w-full resize-none rounded-xl border border-[var(--stroke)] px-3 py-2 text-sm text-[var(--gray-text)] outline-none focus:border-[var(--primary-blue)]"
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              className="rounded-full bg-[var(--secondary-purple)] px-3 py-1 text-xs font-semibold text-white transition hover:brightness-110"
            >
              Save
            </button>
            <button type="button" onClick={() => setDraft(null)} className={actionClass}>
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <>
          <h4 className="break-words font-display text-base font-semibold text-[var(--navy-dark)]">
            {card.title}
          </h4>
          <p className="mt-2 break-words text-sm leading-6 text-[var(--gray-text)]">
            {card.details}
          </p>
          <div className="-ml-2 mt-2 flex flex-wrap">
            <button
              type="button"
              ref={setActivatorNodeRef}
              {...attributes}
              className={clsx(actionClass, "cursor-grab")}
              aria-label={`Move ${card.title}`}
            >
              Move
            </button>
            <button
              type="button"
              onClick={() => setDraft({ title: card.title, details: card.details })}
              className={actionClass}
              aria-label={`Edit ${card.title}`}
            >
              Edit
            </button>
            <button
              type="button"
              onClick={handleDelete}
              className={actionClass}
              aria-label={`Delete ${card.title}`}
            >
              Remove
            </button>
          </div>
        </>
      )}
    </article>
  );
};
