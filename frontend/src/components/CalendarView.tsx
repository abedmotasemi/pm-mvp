"use client";

import clsx from "clsx";
import { useState } from "react";
import { monthDays } from "@/lib/calendar";
import {
  DONE_COLUMN_ID,
  isOverdue,
  matchesFilter,
  today,
  type BoardData,
  type CardFilter,
} from "@/lib/kanban";
import { Button } from "@/components/ui";

type CalendarViewProps = {
  board: BoardData;
  filter: CardFilter;
  onOpenCard: (cardId: string) => void;
};

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export const CalendarView = ({ board, filter, onOpenCard }: CalendarViewProps) => {
  const [month, setMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  const cards = board.columns.flatMap((column) => {
    const isDone = column.id === DONE_COLUMN_ID;
    return column.cardIds
      .map((id) => ({ card: board.cards[id], isDone }))
      .filter(({ card }) => matchesFilter(card, isDone, filter));
  });
  const undated = cards.filter(({ card }) => !card.due_date).length;

  const moveMonth = (offset: number) =>
    setMonth(new Date(month.getFullYear(), month.getMonth() + offset, 1));

  return (
    <section
      aria-label="Calendar"
      className="rounded-3xl border border-[var(--stroke)] bg-white p-4 shadow-[var(--shadow)]"
    >
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <h2 aria-live="polite" className="flex-1 font-display text-lg font-semibold">
          {month.toLocaleDateString(undefined, { month: "long", year: "numeric" })}
        </h2>
        <Button onClick={() => moveMonth(-1)}>Previous month</Button>
        <Button onClick={() => moveMonth(1)}>Next month</Button>
      </div>
      {/* Focusable, so that the keyboard can scroll it on a narrow screen. */}
      <div role="group" aria-label="Days" tabIndex={0} className="overflow-x-auto">
        <div className="grid min-w-[700px] grid-cols-7 gap-px bg-[var(--stroke)]">
          {WEEKDAYS.map((weekday) => (
            <div
              key={weekday}
              className="bg-white p-2 text-xs font-semibold text-[var(--gray-text)]"
            >
              {weekday}
            </div>
          ))}
          {monthDays(month.getFullYear(), month.getMonth()).map(({ iso, day, isInMonth }) => (
            <div
              key={iso}
              data-testid={`day-${iso}`}
              className={clsx("min-h-24 min-w-0 p-2", isInMonth ? "bg-white" : "bg-[var(--surface)]")}
            >
              <span
                aria-current={iso === today() ? "date" : undefined}
                className={clsx(
                  "text-xs font-semibold",
                  iso === today() && "rounded-full bg-[var(--accent-yellow)] px-2 py-0.5"
                )}
              >
                {day}
              </span>
              <ul className="mt-1 space-y-1">
                {cards
                  .filter(({ card }) => card.due_date === iso)
                  .map(({ card, isDone }) => (
                    <li key={card.id}>
                      <button
                        type="button"
                        onClick={() => onOpenCard(card.id)}
                        title={card.title}
                        className={clsx(
                          "w-full truncate rounded-lg px-2 py-1 text-left text-xs font-medium hover:underline",
                          isOverdue(card, isDone)
                            ? "bg-red-100 text-red-700"
                            : "bg-[var(--primary-blue)]/10",
                          isDone && "line-through"
                        )}
                      >
                        {card.title}
                      </button>
                    </li>
                  ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
      {undated > 0 ? (
        <p className="mt-3 text-sm text-[var(--gray-text)]">
          {undated} {undated === 1 ? "card has" : "cards have"} no due date.
        </p>
      ) : null}
    </section>
  );
};
