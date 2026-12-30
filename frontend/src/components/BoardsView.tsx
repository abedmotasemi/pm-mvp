"use client";

import { useState, type FormEvent } from "react";
import { createBoard, fetchBoards, type BoardSummary } from "@/lib/api";
import { useAction } from "@/lib/useAction";
import { useRemote } from "@/lib/useRemote";
import { boardHref, navigate } from "@/lib/useRoute";
import { CardSearch } from "@/components/CardSearch";
import { Button, ErrorText, Field, inputClass, LoadState, Page, Panel } from "@/components/ui";

const BoardTile = ({ board }: { board: BoardSummary }) => {
  const percent = board.card_count ? Math.round((100 * board.done_count) / board.card_count) : 0;
  return (
    <li>
      <a
        href={boardHref(board.id)}
        className="block h-full rounded-3xl border border-[var(--stroke)] bg-white p-6 shadow-[var(--shadow)] transition hover:border-[var(--primary-blue)]"
      >
        <h2 className="break-words font-display text-lg font-semibold">{board.name}</h2>
        {board.description ? (
          <p className="mt-1 line-clamp-2 text-sm text-[var(--gray-text)]">{board.description}</p>
        ) : null}
        <div className="mt-4 h-2 overflow-hidden rounded-full bg-[var(--surface)]">
          <div className="h-full bg-[var(--accent-yellow)]" style={{ width: `${percent}%` }} />
        </div>
        <p className="mt-2 text-xs font-medium text-[var(--gray-text)]">
          {board.done_count} of {board.card_count} cards done
          {board.member_count > 1 ? ` · ${board.member_count} members` : ""}
          {board.role !== "owner" ? ` · ${board.role}, owned by ${board.owner}` : ""}
        </p>
      </a>
    </li>
  );
};

const NewBoardForm = ({ onCancel }: { onCancel: () => void }) => {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const { isBusy, error, run } = useAction();

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => navigate(boardHref((await createBoard(name, description)).id)));
  };

  return (
    <Panel title="New board">
      <form onSubmit={handleSubmit} className="space-y-4">
        <Field label="Name">
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            className={inputClass}
            maxLength={100}
            required
            autoFocus
          />
        </Field>
        <Field label="Description (optional)">
          <textarea
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            className={inputClass}
            maxLength={500}
            rows={2}
          />
        </Field>
        <ErrorText>{error}</ErrorText>
        <div className="flex gap-2">
          <Button type="submit" variant="primary" disabled={isBusy}>
            Create board
          </Button>
          <Button onClick={onCancel}>Cancel</Button>
        </div>
      </form>
    </Panel>
  );
};

export const BoardsView = () => {
  const { data: boards, error, reload } = useRemote(fetchBoards);
  const [isCreating, setIsCreating] = useState(false);
  const [showArchived, setShowArchived] = useState(false);

  if (!boards) {
    return <LoadState error={error} onRetry={() => void reload()} />;
  }

  const archivedCount = boards.filter((board) => board.is_archived).length;
  const visible = boards.filter((board) => board.is_archived === showArchived);

  return (
    <Page title={showArchived ? "Archived boards" : "Boards"}>
      <CardSearch />
      <div className="flex gap-2">
        <Button variant="primary" onClick={() => setIsCreating(true)}>
          New board
        </Button>
        {archivedCount > 0 || showArchived ? (
          <Button onClick={() => setShowArchived(!showArchived)}>
            {showArchived ? "Show active boards" : `Show archived (${archivedCount})`}
          </Button>
        ) : null}
      </div>
      {isCreating ? <NewBoardForm onCancel={() => setIsCreating(false)} /> : null}
      {visible.length > 0 ? (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((board) => (
            <BoardTile key={board.id} board={board} />
          ))}
        </ul>
      ) : (
        <p className="text-sm text-[var(--gray-text)]">There are no boards here.</p>
      )}
    </Page>
  );
};
