import clsx from "clsx";
import { formatDate, isOverdue, type Card } from "@/lib/kanban";

const badge = "rounded-full px-2 py-0.5 text-[11px] font-semibold";

const priorityStyles = {
  low: "bg-[var(--surface)] text-[var(--navy-dark)]",
  medium: "bg-[var(--accent-yellow)]/20 text-[var(--navy-dark)]",
  high: "bg-red-100 text-red-700",
};

type CardBadgesProps = { card: Card; isDone: boolean; assigneeName?: string };

export const CardBadges = ({ card, isDone, assigneeName }: CardBadgesProps) => {
  const overdue = isOverdue(card, isDone);
  const doneItems = card.checklist.filter((item) => item.done).length;

  return (
    <div className="mt-2 flex flex-wrap gap-1.5 empty:hidden">
      {card.priority !== "none" ? (
        <span className={clsx(badge, priorityStyles[card.priority])}>{card.priority} priority</span>
      ) : null}
      {card.due_date ? (
        <span
          className={clsx(badge, overdue ? "bg-red-100 text-red-700" : "bg-[var(--surface)]")}
        >
          {overdue ? "Overdue" : "Due"} {formatDate(card.due_date)}
        </span>
      ) : null}
      {card.checklist.length > 0 ? (
        <span className={clsx(badge, "bg-[var(--surface)]")}>
          {doneItems}/{card.checklist.length} steps
        </span>
      ) : null}
      {card.labels.map((label) => (
        <span key={label} className={clsx(badge, "bg-[var(--primary-blue)]/10")}>
          {label}
        </span>
      ))}
      {assigneeName ? (
        <span className={clsx(badge, "bg-[var(--secondary-purple)]/10")}>{assigneeName}</span>
      ) : null}
    </div>
  );
};
