import { boardToCsv, workload } from "@/lib/report";
import { board as base } from "@/test/fixtures";

const board = {
  ...base,
  cards: {
    ...base.cards,
    "card-1": {
      ...base.cards["card-1"],
      title: '=SUM("A1")',
      details: "Two\nlines",
      assignee: "ann",
      due_date: "2020-01-01",
      labels: ["a", "b"],
      checklist: [{ id: "s", text: "Step", done: true }],
    },
    "card-7": { ...base.cards["card-7"], assignee: "ann", due_date: "2020-01-01" },
  },
};

it("counts the cards of each person", () => {
  expect(workload(board)).toEqual([
    { name: "Sam User", open: 0, overdue: 0, done: 0 },
    { name: "Ann Lee", open: 1, overdue: 1, done: 1 },
    { name: "Unassigned", open: 5, overdue: 0, done: 1 },
  ]);
});

it("exports every card as CSV, with formulas disabled", () => {
  const csv = boardToCsv(board);
  expect(csv.split("\r\n")).toHaveLength(9);
  expect(csv.split("\r\n")[1]).toBe(
    `"'=SUM(""A1"")","Two\nlines","Backlog","none","2020-01-01","ann","a, b","1 of 1"`
  );
});
