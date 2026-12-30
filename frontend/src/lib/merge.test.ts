import { moveCard, newCard, type BoardData, type Card } from "@/lib/kanban";
import { mergeBoards } from "@/lib/merge";
import { board as base } from "@/test/fixtures";

const edit = (board: BoardData, id: string, changes: Partial<Card>): BoardData => ({
  ...board,
  cards: { ...board.cards, [id]: { ...board.cards[id], ...changes } },
});
const move = (board: BoardData, id: string, over: string): BoardData => ({
  ...board,
  columns: moveCard(board.columns, id, over),
});
const add = (board: BoardData, id: string, columnId: string): BoardData => ({
  ...board,
  cards: { ...board.cards, [id]: newCard(id, id, "") },
  columns: board.columns.map((column) =>
    column.id === columnId ? { ...column, cardIds: [...column.cardIds, id] } : column
  ),
});
const remove = (board: BoardData, id: string): BoardData => ({
  ...board,
  cards: Object.fromEntries(Object.entries(board.cards).filter(([other]) => other !== id)),
  columns: board.columns.map((column) => ({
    ...column,
    cardIds: column.cardIds.filter((other) => other !== id),
  })),
});
const rename = (board: BoardData, index: number, title: string): BoardData => ({
  ...board,
  columns: board.columns.map((column, i) => (i === index ? { ...column, title } : column)),
});
const idsIn = (board: BoardData, columnId: string) =>
  board.columns.find((column) => column.id === columnId)?.cardIds;

/** The rule the backend enforces: every card is in exactly one column. */
const expectValid = (board: BoardData) =>
  expect(board.columns.flatMap((column) => column.cardIds).sort()).toEqual(
    Object.keys(board.cards).sort()
  );

it("changes nothing when only they made changes", () => {
  const theirs = move(edit(rename(base, 0, "Theirs"), "card-1", { title: "T" }), "card-3", "card-4");
  expect(mergeBoards(base, base, theirs)).toEqual(theirs);
});

it("keeps my version when only I made changes", () => {
  const mine = remove(add(move(base, "card-2", "card-1"), "new", "col-done"), "card-5");
  expect(mergeBoards(base, mine, base)).toEqual(mine);
});

it("combines edits to different fields of one card", () => {
  const merged = mergeBoards(
    base,
    edit(base, "card-1", { title: "Mine" }),
    edit(base, "card-1", { title: "Theirs", priority: "high" })
  );
  expect(merged.cards["card-1"]).toMatchObject({ title: "Mine", priority: "high" });
});

it("combines column titles", () => {
  const merged = mergeBoards(base, rename(base, 0, "Mine"), rename(base, 1, "Theirs"));
  expect(merged.columns.slice(0, 2).map((column) => column.title)).toEqual(["Mine", "Theirs"]);
});

it("keeps cards both of us added to one column", () => {
  const merged = mergeBoards(
    base,
    add(base, "mine", "col-review"),
    add(base, "theirs", "col-review")
  );
  expect(idsIn(merged, "col-review")).toEqual(["card-6", "theirs", "mine"]);
  expectValid(merged);
});

it("keeps my move and their edit of the same card", () => {
  const merged = mergeBoards(
    base,
    move(base, "card-1", "col-done"),
    edit(base, "card-1", { title: "Theirs" })
  );
  expect(idsIn(merged, "col-done")).toContain("card-1");
  expect(merged.cards["card-1"].title).toBe("Theirs");
  expectValid(merged);
});

it("puts a card in my column when we both moved it", () => {
  const merged = mergeBoards(
    base,
    move(base, "card-1", "col-done"),
    move(base, "card-1", "col-review")
  );
  expect(idsIn(merged, "col-done")).toContain("card-1");
  expect(idsIn(merged, "col-review")).toEqual(["card-6"]);
  expectValid(merged);
});

it.each([
  ["they", edit(base, "card-1", { title: "Mine" }), remove(base, "card-1")],
  ["they", move(base, "card-1", "col-done"), remove(base, "card-1")],
  ["I", remove(base, "card-1"), edit(base, "card-1", { title: "Theirs" })],
  ["I", remove(base, "card-1"), move(base, "card-1", "col-done")],
])("leaves a card deleted when %s deleted it", (_, mine, theirs) => {
  const merged = mergeBoards(base, mine, theirs);
  expect(merged.cards["card-1"]).toBeUndefined();
  expectValid(merged);
});

it("unassigns a card given to someone who has left the board", () => {
  const theirs = { ...base, members: base.members.slice(0, 1) };
  const merged = mergeBoards(base, edit(base, "card-1", { assignee: "ann" }), theirs);
  expect(merged.cards["card-1"].assignee).toBeNull();
});

it("always produces a valid board", () => {
  // A small seeded generator, so that a failure can be repeated.
  let seed = 1;
  const random = (limit: number) => {
    seed = (seed * 48271) % 2147483647;
    return seed % limit;
  };
  const change = (board: BoardData, name: string) => {
    const ids = Object.keys(board.cards);
    const id = ids[random(ids.length)];
    const columnId = board.columns[random(5)].id;
    return [
      () => move(board, id, columnId),
      () => move(board, id, ids[random(ids.length)]),
      () => add(board, name, columnId),
      () => (ids.length > 2 ? remove(board, id) : board),
    ][random(4)]();
  };
  for (let round = 0; round < 500; round++) {
    let mine = base;
    let theirs = base;
    for (let step = 0; step < 4; step++) {
      mine = change(mine, `mine-${step}`);
      theirs = change(theirs, `theirs-${step}`);
    }
    expectValid(mergeBoards(base, mine, theirs));
  }
});
