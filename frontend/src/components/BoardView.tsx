"use client";

import { useEffect, useState } from "react";
import type { User } from "@/lib/api";
import { NO_FILTER, type Card } from "@/lib/kanban";
import { useBoard } from "@/lib/useBoard";
import { boardHref, navigate } from "@/lib/useRoute";
import { ActivityDialog } from "@/components/ActivityDialog";
import { AIChat } from "@/components/AIChat";
import { BoardSettingsDialog } from "@/components/BoardSettingsDialog";
import { CalendarView } from "@/components/CalendarView";
import { CardDialog } from "@/components/CardDialog";
import { FilterBar } from "@/components/FilterBar";
import { KanbanBoard } from "@/components/KanbanBoard";
import { ReportDialog } from "@/components/ReportDialog";
import { Button, LoadState } from "@/components/ui";

export type SaveBoard = () => Promise<boolean>;

type BoardViewProps = {
  boardId: number;
  /** The card whose dialog is open. It is part of the URL. */
  cardId: string | null;
  user: User;
  /** Shares the save function, so that pending edits are saved before logging out. */
  onSaveReady: (save: SaveBoard | null) => void;
};

export const BoardView = ({ boardId, cardId, user, onSaveReady }: BoardViewProps) => {
  const { board, loadError, saveError, isSaving, isChatting, load, change, save, refresh, chat } =
    useBoard(boardId);
  const [filter, setFilter] = useState(NO_FILTER);
  const [isCalendar, setIsCalendar] = useState(false);
  const [dialog, setDialog] = useState<"settings" | "activity" | "report" | null>(null);

  useEffect(() => {
    onSaveReady(save);
    return () => onSaveReady(null);
  }, [onSaveReady, save]);

  if (!board) {
    return <LoadState error={loadError} onRetry={() => void load()} />;
  }

  const isReadOnly = board.role === "viewer" || board.is_archived;
  const openCard = cardId ? board.cards[cardId] : undefined;

  const showCard = (id: string) => navigate(boardHref(boardId, id));

  const saveAndRefresh = async () => {
    if (await save()) {
      await refresh();
    }
  };

  const editCard = (card: Card, changes: Partial<Card>) =>
    change({ ...board, cards: { ...board.cards, [card.id]: { ...card, ...changes } } });

  return (
    <main className="mx-auto flex max-w-[1500px] flex-col gap-6 px-6 pb-16 pt-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="break-words font-display text-3xl font-semibold">{board.name}</h1>
          {board.description ? (
            <p className="mt-1 max-w-2xl break-words text-sm text-[var(--gray-text)]">
              {board.description}
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <p role="status" className="text-sm font-semibold text-[var(--primary-blue)]">
            {isSaving ? "Saving changes..." : ""}
          </p>
          <Button onClick={() => setIsCalendar(!isCalendar)}>
            {isCalendar ? "Show board" : "Show calendar"}
          </Button>
          <Button onClick={() => setDialog("report")}>Report</Button>
          <Button onClick={() => setDialog("activity")}>Activity</Button>
          <Button onClick={() => setDialog("settings")}>
            {board.role === "owner" ? "Settings and members" : "Members"}
          </Button>
        </div>
      </header>

      {saveError ? (
        <div role="alert" className="flex items-center gap-3 text-sm font-medium text-red-600">
          <p>{saveError}</p>
          <button type="button" onClick={() => void save()} className="underline">
            Retry
          </button>
        </div>
      ) : null}
      {isReadOnly ? (
        <p className="rounded-2xl bg-[var(--accent-yellow)]/20 px-4 py-3 text-sm font-medium">
          {board.is_archived
            ? "This board is archived and cannot be changed."
            : "You can view this board, but not change it."}
        </p>
      ) : (
        <AIChat onSend={chat} />
      )}

      <FilterBar board={board} filter={filter} onChange={setFilter} />
      {isCalendar ? (
        <CalendarView board={board} filter={filter} onOpenCard={showCard} />
      ) : (
        <KanbanBoard
          board={board}
          filter={filter}
          onBoardChange={change}
          onOpenCard={showCard}
          isReadOnly={isReadOnly}
          isLocked={isChatting}
        />
      )}

      {openCard ? (
        <CardDialog
          key={openCard.id}
          boardId={boardId}
          card={openCard}
          members={board.members}
          username={user.username}
          isOwner={board.role === "owner"}
          isReadOnly={isReadOnly || isChatting}
          onSave={(changes) => editCard(openCard, changes)}
          onClose={() => navigate(boardHref(boardId))}
        />
      ) : null}
      {dialog === "settings" ? (
        <BoardSettingsDialog
          board={board}
          username={user.username}
          onChanged={saveAndRefresh}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog === "report" ? <ReportDialog board={board} onClose={() => setDialog(null)} /> : null}
      {dialog === "activity" ? (
        <ActivityDialog boardId={boardId} onClose={() => setDialog(null)} />
      ) : null}
    </main>
  );
};
