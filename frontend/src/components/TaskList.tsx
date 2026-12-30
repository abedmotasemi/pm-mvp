import type { Task } from "@/lib/api";
import { boardHref } from "@/lib/useRoute";
import { CardBadges } from "@/components/CardBadges";

/** Cards from any board, each linking to its dialog. */
export const TaskList = ({ tasks }: { tasks: Task[] }) => (
  <ul className="divide-y divide-[var(--stroke)]">
    {tasks.map((task) => (
      <li key={`${task.board_id}-${task.card.id}`} className="py-3">
        <a
          href={boardHref(task.board_id, task.card.id)}
          className="break-words font-semibold text-[var(--primary-blue)] hover:underline"
        >
          {task.card.title}
        </a>
        <p className="text-xs text-[var(--gray-text)]">
          {task.board_name} · {task.column_title}
        </p>
        <CardBadges card={task.card} isDone={task.is_done} />
      </li>
    ))}
  </ul>
);
