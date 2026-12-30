import type { BoardContent, BoardData, Card } from "@/lib/kanban";

const isSame = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

const columnOf = (board: BoardContent, cardId: string) =>
  board.columns.find((column) => column.cardIds.includes(cardId))?.id;

const cardIdsOf = (board: BoardContent, columnId: string) =>
  board.columns.find((column) => column.id === columnId)?.cardIds ?? [];

/** Puts each card of `others` that is missing from `ids` after the card it followed there. */
const insertMissing = (ids: string[], others: string[]) => {
  const result = [...ids];
  others.forEach((id, index) => {
    if (!result.includes(id)) {
      const previous = others.slice(0, index).findLast((other) => result.includes(other));
      result.splice(previous ? result.indexOf(previous) + 1 : 0, 0, id);
    }
  });
  return result;
};

/**
 * Applies the changes between `base` and `mine` to `theirs`, a newer version of
 * the same board. Where both changed the same thing, mine wins. A card that
 * either side deleted stays deleted.
 */
export const mergeBoards = (
  base: BoardContent,
  mine: BoardContent,
  theirs: BoardData
): BoardData => {
  const usernames = theirs.members.map((member) => member.username);

  const mergeCard = (id: string): Card => {
    const original = base.cards[id];
    const edited = mine.cards[id];
    const current = theirs.cards[id];
    const merged =
      original && edited && current
        ? {
            ...current,
            ...Object.fromEntries(
              Object.entries(edited).filter(
                ([field, value]) => !isSame(value, original[field as keyof Card])
              )
            ),
          }
        : (current ?? edited);
    // The assignee may have been removed from the board in the meantime.
    return merged.assignee && !usernames.includes(merged.assignee)
      ? { ...merged, assignee: null }
      : merged;
  };

  const cardIds = [
    ...Object.keys(theirs.cards).filter((id) => mine.cards[id] || !base.cards[id]),
    ...Object.keys(mine.cards).filter((id) => !theirs.cards[id] && !base.cards[id]),
  ];
  const mergedColumnOf = (id: string) => {
    const mineColumn = columnOf(mine, id);
    return mineColumn && mineColumn !== columnOf(base, id) ? mineColumn : columnOf(theirs, id);
  };

  const columns = theirs.columns.map((column) => {
    const members = cardIds.filter((id) => mergedColumnOf(id) === column.id);
    const inColumn = (id: string) => members.includes(id);
    const baseIds = cardIdsOf(base, column.id);
    const mineIds = cardIdsOf(mine, column.id);
    const theirIds = column.cardIds;

    const ids = isSame(baseIds, mineIds)
      ? insertMissing(theirIds.filter(inColumn), mineIds.filter(inColumn))
      : insertMissing(mineIds.filter(inColumn), theirIds.filter(inColumn));

    const baseTitle = base.columns.find((other) => other.id === column.id)?.title;
    const mineTitle = mine.columns.find((other) => other.id === column.id)?.title;
    return {
      ...column,
      title: mineTitle && mineTitle !== baseTitle ? mineTitle : column.title,
      cardIds: ids,
    };
  });

  return {
    ...theirs,
    columns,
    cards: Object.fromEntries(cardIds.map((id) => [id, mergeCard(id)])),
  };
};
