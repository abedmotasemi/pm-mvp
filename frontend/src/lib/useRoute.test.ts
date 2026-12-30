import { boardHref, parseRoute } from "@/lib/useRoute";

it.each([
  ["", { view: "boards" }],
  ["#/", { view: "boards" }],
  ["#/unknown", { view: "boards" }],
  ["#/boards/abc", { view: "boards" }],
  ["#/boards/3/%zz", { view: "board", boardId: 3, cardId: null }],
  ["#/my-work", { view: "my-work" }],
  ["#/boards/3", { view: "board", boardId: 3, cardId: null }],
  [boardHref(3, "a/b c"), { view: "board", boardId: 3, cardId: "a/b c" }],
])("parses %s", (hash, route) => {
  expect(parseRoute(hash)).toEqual(route);
});
