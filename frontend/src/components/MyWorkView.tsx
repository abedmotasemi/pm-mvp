"use client";

import { fetchTasks, type Task } from "@/lib/api";
import { isOverdue } from "@/lib/kanban";
import { useRemote } from "@/lib/useRemote";
import { TaskList } from "@/components/TaskList";
import { LoadState, Page, Panel } from "@/components/ui";

// Cards without a due date come last.
const byDueDate = (a: Task, b: Task) =>
  (a.card.due_date ?? "9999").localeCompare(b.card.due_date ?? "9999");

export const MyWorkView = () => {
  const { data: tasks, error, reload } = useRemote(fetchTasks);

  if (!tasks) {
    return <LoadState error={error} onRetry={() => void reload()} />;
  }

  const groups = [
    { title: "Overdue", tasks: tasks.filter((task) => isOverdue(task.card, task.is_done)) },
    {
      title: "To do",
      tasks: tasks.filter((task) => !task.is_done && !isOverdue(task.card, task.is_done)),
    },
    { title: "Done", tasks: tasks.filter((task) => task.is_done) },
  ].filter((group) => group.tasks.length > 0);

  return (
    <Page title="My work">
      {groups.length === 0 ? (
        <p className="text-sm text-[var(--gray-text)]">
          Nothing is assigned to you. Cards assigned to you on any board appear here.
        </p>
      ) : null}
      {groups.map((group) => (
        <Panel key={group.title} title={`${group.title} (${group.tasks.length})`}>
          <TaskList tasks={group.tasks.toSorted(byDueDate)} />
        </Panel>
      ))}
    </Page>
  );
};
