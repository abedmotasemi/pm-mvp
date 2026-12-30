import { NO_FILTER, PRIORITIES, type BoardData, type CardFilter } from "@/lib/kanban";
import { Button, inputClass } from "@/components/ui";

type FilterBarProps = {
  board: BoardData;
  filter: CardFilter;
  onChange: (filter: CardFilter) => void;
};

export const FilterBar = ({ board, filter, onChange }: FilterBarProps) => {
  const labels = [...new Set(Object.values(board.cards).flatMap((card) => card.labels))].sort();
  const selects = [
    {
      key: "assignee" as const,
      label: "Assignee",
      all: "Anyone",
      options: board.members.map((member) => [member.username, member.display_name]),
    },
    {
      key: "priority" as const,
      label: "Priority",
      all: "Any priority",
      options: PRIORITIES.map((priority) => [priority, `${priority} priority`]),
    },
    {
      key: "label" as const,
      label: "Label",
      all: "Any label",
      options: labels.map((label) => [label, label]),
    },
  ];

  return (
    <section aria-label="Filter cards" className="flex flex-wrap items-center gap-3">
      <input
        type="search"
        value={filter.text}
        onChange={(event) => onChange({ ...filter, text: event.target.value })}
        placeholder="Search cards"
        aria-label="Search cards"
        className={`${inputClass} sm:max-w-60`}
      />
      {selects.map(({ key, label, all, options }) => (
        <select
          key={key}
          value={filter[key]}
          onChange={(event) => onChange({ ...filter, [key]: event.target.value })}
          aria-label={`Filter by ${label.toLowerCase()}`}
          className={`${inputClass} sm:max-w-44`}
        >
          <option value="">{all}</option>
          {options.map(([value, text]) => (
            <option key={value} value={value}>
              {text}
            </option>
          ))}
        </select>
      ))}
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={filter.overdueOnly}
          onChange={(event) => onChange({ ...filter, overdueOnly: event.target.checked })}
        />
        Overdue
      </label>
      {JSON.stringify(filter) !== JSON.stringify(NO_FILTER) ? (
        <Button onClick={() => onChange(NO_FILTER)}>Clear filters</Button>
      ) : null}
    </section>
  );
};
