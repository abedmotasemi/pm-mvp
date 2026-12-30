"use client";

import { useState } from "react";
import clsx from "clsx";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  closestCorners,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { KanbanColumn } from "@/components/KanbanColumn";
import { KanbanCardPreview } from "@/components/KanbanCardPreview";
import {
  createId,
  DONE_COLUMN_ID,
  matchesFilter,
  moveCard,
  newCard,
  NO_FILTER,
  type BoardData,
  type CardFilter,
} from "@/lib/kanban";

type KanbanBoardProps = {
  board: BoardData;
  onBoardChange: (board: BoardData) => void;
  onOpenCard: (cardId: string) => void;
  filter?: CardFilter;
  isReadOnly?: boolean;
  isLocked?: boolean;
};

export const KanbanBoard = ({
  board,
  onBoardChange,
  onOpenCard,
  filter = NO_FILTER,
  isReadOnly = false,
  isLocked = false,
}: KanbanBoardProps) => {
  const [activeCardId, setActiveCardId] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleDragStart = (event: DragStartEvent) => {
    setActiveCardId(event.active.id as string);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveCardId(null);

    if (!over || active.id === over.id) {
      return;
    }

    onBoardChange({
      ...board,
      columns: moveCard(board.columns, active.id as string, over.id as string),
    });
  };

  const handleRenameColumn = (columnId: string, title: string) => {
    onBoardChange({
      ...board,
      columns: board.columns.map((column) =>
        column.id === columnId ? { ...column, title } : column
      ),
    });
  };

  const handleAddCard = (columnId: string, title: string, details: string) => {
    const id = createId("card");
    onBoardChange({
      ...board,
      cards: { ...board.cards, [id]: newCard(id, title, details) },
      columns: board.columns.map((column) =>
        column.id === columnId ? { ...column, cardIds: [...column.cardIds, id] } : column
      ),
    });
  };

  const handleDeleteCard = (cardId: string) => {
    onBoardChange({
      ...board,
      cards: Object.fromEntries(Object.entries(board.cards).filter(([id]) => id !== cardId)),
      columns: board.columns.map((column) => ({
        ...column,
        cardIds: column.cardIds.filter((id) => id !== cardId),
      })),
    });
  };

  const activeCard = activeCardId ? board.cards[activeCardId] : null;

  return (
    <DndContext
      // A fixed id keeps dnd-kit's accessibility ids stable.
      id="kanban"
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={() => setActiveCardId(null)}
    >
      <section
        aria-label="Board"
        inert={isLocked}
        className={clsx(
          "grid gap-6 transition-opacity lg:grid-cols-5",
          isLocked && "opacity-60"
        )}
      >
        {board.columns.map((column) => (
          <KanbanColumn
            key={column.id}
            column={column}
            cards={column.cardIds
              .map((cardId) => board.cards[cardId])
              .filter((card) => matchesFilter(card, column.id === DONE_COLUMN_ID, filter))}
            members={board.members}
            isReadOnly={isReadOnly}
            onRename={handleRenameColumn}
            onAddCard={handleAddCard}
            onOpenCard={onOpenCard}
            onDeleteCard={handleDeleteCard}
          />
        ))}
      </section>
      <DragOverlay>
        {activeCard ? (
          <div className="w-[260px]">
            <KanbanCardPreview card={activeCard} />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
};
