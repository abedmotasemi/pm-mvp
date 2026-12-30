import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BoardView } from "@/components/BoardView";
import { toIsoDate, type BoardContent, type BoardData } from "@/lib/kanban";
import { board, user } from "@/test/fixtures";
import { bodiesOf, fail, ok, server } from "@/test/server";

const open = async (changes: Partial<BoardData> = {}, cardId: string | null = null) => {
  server["GET /api/boards/1"] = () => ok({ ...board, ...changes });
  render(<BoardView boardId={1} cardId={cardId} user={user} onSaveReady={() => {}} />);
  await screen.findByRole("heading", { name: "My board" });
};

const lastSave = () => bodiesOf("PUT /api/boards/1").at(-1) as BoardContent;

describe("card dialog", () => {
  const comment = {
    id: 7,
    username: "ann",
    author: "Ann Lee",
    body: "Looks good",
    created_at: "2026-12-29T10:00:00.000Z",
  };

  it("saves every field", async () => {
    await open({}, "card-1");
    const dialog = within(screen.getByRole("dialog"));
    const title = dialog.getByLabelText("Title");
    await userEvent.clear(title);
    await userEvent.type(title, "Edited");
    await userEvent.clear(dialog.getByLabelText("Details"));
    await userEvent.selectOptions(dialog.getByLabelText("Assignee"), "Ann Lee");
    await userEvent.selectOptions(dialog.getByLabelText("Priority"), "high");
    await userEvent.type(dialog.getByLabelText("Due date"), "2027-01-31");
    await userEvent.type(dialog.getByLabelText(/labels/i), "design, , urgent, design");
    await userEvent.type(dialog.getByLabelText("New step"), "Step one{Enter}");
    await userEvent.type(dialog.getByLabelText("New step"), "Step two");
    await userEvent.click(dialog.getByLabelText("Step one"));
    await userEvent.click(dialog.getByRole("button", { name: "Save" }));

    await waitFor(() =>
      expect(lastSave().cards["card-1"]).toEqual({
        id: "card-1",
        title: "Edited",
        details: "",
        assignee: "ann",
        priority: "high",
        due_date: "2027-01-31",
        labels: ["design", "urgent"],
        checklist: [
          { id: expect.any(String), text: "Step one", done: true },
          { id: expect.any(String), text: "Step two", done: false },
        ],
      })
    );
    const card = within(screen.getByTestId("card-card-1"));
    expect(card.getByText("high priority")).toBeInTheDocument();
    expect(card.getByText("1/2 steps")).toBeInTheDocument();
    expect(card.getByText("Ann Lee")).toBeInTheDocument();
    expect(window.location.hash).toBe("#/boards/1");
  });

  it("keeps changes others made to the card while it was open", async () => {
    await open({}, "card-1");
    const priority = { ...board.cards["card-1"], priority: "high" as const };
    server["GET /api/boards/1"] = () =>
      ok({ ...board, version: 2, cards: { ...board.cards, "card-1": priority } });
    act(() => void window.dispatchEvent(new Event("focus")));
    await screen.findByText("high priority", { selector: "span" });

    await userEvent.type(screen.getByLabelText("Title"), "!");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(lastSave().cards["card-1"].title).toBe("Align roadmap themes!"));
    expect(lastSave().cards["card-1"].priority).toBe("high");
  });

  it("asks before discarding changes", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    await open({}, "card-1");
    window.location.hash = "#/boards/1/card-1";
    await userEvent.type(screen.getByLabelText("Title"), "!");
    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(window.location.hash).toBe("#/boards/1/card-1");
    expect(screen.getByLabelText("Title")).toHaveValue("Align roadmap themes!");

    confirm.mockReturnValue(true);
    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(window.location.hash).toBe("#/boards/1");
    expect(bodiesOf("PUT /api/boards/1")).toEqual([]);
  });

  it("asks once when the browser closes the dialog itself", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    await open({}, "card-1");
    await userEvent.type(screen.getByLabelText("Title"), "!");
    const dialog = screen.getByRole<HTMLDialogElement>("dialog");
    dialog.open = false;
    fireEvent(dialog, new Event("close"));
    expect(dialog.open).toBe(true);
    expect(confirm).toHaveBeenCalledTimes(1);

    await userEvent.keyboard("{Escape}");
    expect(confirm).toHaveBeenCalledTimes(2);
  });

  it("closes an unchanged card without asking", async () => {
    const confirm = vi.spyOn(window, "confirm");
    await open({}, "card-1");
    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(window.location.hash).toBe("#/boards/1");
    expect(confirm).not.toHaveBeenCalled();
  });

  it("does not save an unchanged card", async () => {
    await open({}, "card-1");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(window.location.hash).toBe("#/boards/1");
    expect(bodiesOf("PUT /api/boards/1")).toEqual([]);
  });

  it("removes a step", async () => {
    const checklist = [{ id: "a", text: "Old step", done: false }];
    const cards = { ...board.cards, "card-1": { ...board.cards["card-1"], checklist } };
    await open({ cards }, "card-1");
    await userEvent.click(screen.getByRole("button", { name: "Delete step Old step" }));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(lastSave().cards["card-1"].checklist).toEqual([]));
  });

  it("adds and deletes comments", async () => {
    const url = "/api/boards/1/cards/card-1/comments";
    let comments: unknown[] = [];
    server[`GET ${url}`] = () => ok(comments);
    server[`POST ${url}`] = () => {
      comments = [comment];
      return ok(comment);
    };
    server["DELETE /api/boards/1/comments/7"] = () => {
      comments = [];
      return { status: 204, body: null };
    };
    await open({}, "card-1");
    await screen.findByText("No comments yet.");
    await userEvent.type(screen.getByLabelText("New comment"), "Looks good");
    await userEvent.click(screen.getByRole("button", { name: "Comment" }));
    const listed = await screen.findByText("Looks good", { selector: "p" });
    expect(bodiesOf(`POST ${url}`)).toEqual([{ body: "Looks good" }]);
    expect(screen.getByLabelText("New comment")).toHaveValue("");

    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(listed).not.toBeInTheDocument());
  });

  it("is read only for viewers", async () => {
    server["GET /api/boards/1/cards/card-1/comments"] = () => ok([comment]);
    await open({ role: "viewer" }, "card-1");
    expect(screen.getByLabelText("Title")).toBeDisabled();
    expect(await screen.findByText("Looks good")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /^(save|comment|delete|send)$/i })
    ).not.toBeInTheDocument();
    expect(screen.getByText(/you can view this board/i)).toBeInTheDocument();
  });
});

it("filters cards and clears the filter", async () => {
  const cards = {
    ...board.cards,
    "card-1": { ...board.cards["card-1"], labels: ["design"], due_date: "2020-01-01" },
    "card-2": { ...board.cards["card-2"], labels: ["design"], assignee: "ann" },
  };
  await open({ cards });
  const count = () => screen.getAllByTestId(/^card-/).length;

  await userEvent.selectOptions(screen.getByLabelText("Filter by label"), "design");
  expect(count()).toBe(2);
  await userEvent.click(screen.getByLabelText("Overdue"));
  expect(count()).toBe(1);
  await userEvent.click(screen.getByRole("button", { name: "Clear filters" }));
  expect(count()).toBe(8);
  await userEvent.selectOptions(screen.getByLabelText("Filter by assignee"), "Ann Lee");
  expect(count()).toBe(1);
});

it("shows cards on a calendar", async () => {
  const month = new Date();
  const dayIn = (offset: number) =>
    toIsoDate(new Date(month.getFullYear(), month.getMonth() + offset, 15));
  const cards = {
    ...board.cards,
    "card-1": { ...board.cards["card-1"], due_date: dayIn(0) },
    "card-2": { ...board.cards["card-2"], due_date: dayIn(1) },
  };
  await open({ cards });
  await userEvent.click(screen.getByRole("button", { name: "Show calendar" }));
  const day = (offset: number) => within(screen.getByTestId(`day-${dayIn(offset)}`));
  expect(screen.getByText("6 cards have no due date.")).toBeInTheDocument();
  await userEvent.click(day(0).getByRole("button", { name: "Align roadmap themes" }));
  expect(window.location.hash).toBe("#/boards/1/card-1");

  await userEvent.click(screen.getByRole("button", { name: "Next month" }));
  expect(day(1).getByRole("button", { name: "Gather customer signals" })).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Previous month" }));
  expect(day(0).getByRole("button")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Show board" }));
  expect(screen.getAllByTestId(/^column-/)).toHaveLength(5);
});

it("shows the activity", async () => {
  server["GET /api/boards/1/activity"] = () =>
    ok([{ id: 1, author: "Ann Lee", message: 'added "X"', created_at: "2026-12-29T10:00:00Z" }]);
  await open();
  await userEvent.click(screen.getByRole("button", { name: "Activity" }));
  expect(await screen.findByText(/added "X"/)).toBeInTheDocument();
});

it("reports on the board and downloads it", async () => {
  const createObjectURL = vi.fn(() => "blob:csv");
  Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() });
  const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  await open();
  await userEvent.click(screen.getByRole("button", { name: "Report" }));
  expect(screen.getByRole("row", { name: "Unassigned 6 0 2" })).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: /download/i }));
  expect(createObjectURL).toHaveBeenCalledWith(expect.any(Blob));
  expect(click).toHaveBeenCalled();
});

describe("settings", () => {
  const openSettings = async (changes: Partial<BoardData> = {}) => {
    await open(changes);
    await userEvent.click(screen.getByRole("button", { name: /members/i }));
    return within(screen.getByRole("dialog"));
  };

  it("renames the board", async () => {
    const dialog = await openSettings();
    const renamed = { ...board, name: "Renamed" };
    server["PATCH /api/boards/1"] = () => ok(renamed);
    server["GET /api/boards/1"] = () => ok(renamed);
    await userEvent.clear(dialog.getByLabelText("Name"));
    await userEvent.type(dialog.getByLabelText("Name"), "Renamed");
    await userEvent.click(dialog.getByRole("button", { name: "Save details" }));
    expect(await screen.findByRole("heading", { name: "Renamed" })).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("adds, changes and removes members", async () => {
    const dialog = await openSettings();
    server["PUT /api/boards/1/members/bob"] = () => fail(404, "There is no user called bob");
    await userEvent.type(dialog.getByLabelText(/add a member/i), "bob");
    await userEvent.click(dialog.getByRole("button", { name: "Add member" }));
    expect(await dialog.findByRole("alert")).toHaveTextContent("no user called bob");

    server["PUT /api/boards/1/members/ann"] = () => ok([]);
    await userEvent.selectOptions(dialog.getByLabelText("Role of ann"), "Viewer");
    expect(bodiesOf("PUT /api/boards/1/members/ann")).toEqual([{ role: "viewer" }]);

    server["DELETE /api/boards/1/members/ann"] = () => ({ status: 204, body: null });
    server["GET /api/boards/1"] = () => ok({ ...board, members: [board.members[0]] });
    await userEvent.click(await dialog.findByRole("button", { name: "Remove ann" }));
    await waitFor(() => expect(dialog.queryByText("(ann)")).not.toBeInTheDocument());
  });

  it("transfers ownership after confirmation", async () => {
    const key = "PUT /api/boards/1/owner";
    server[key] = () => ({ status: 204, body: null });
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const dialog = await openSettings();
    const button = dialog.getByRole("button", { name: "Make ann the owner" });
    await userEvent.click(button);
    expect(bodiesOf(key)).toEqual([]);

    confirm.mockReturnValue(true);
    server["GET /api/boards/1"] = () => ok({ ...board, role: "editor" });
    await userEvent.click(button);
    expect(await dialog.findByRole("button", { name: "Leave board" })).toBeInTheDocument();
    expect(bodiesOf(key)).toEqual([{ username: "ann" }]);
  });

  it("copies the board and opens the copy", async () => {
    server["POST /api/boards/1/copy"] = () => ok({ ...board, id: 5 });
    const dialog = await openSettings({ role: "viewer" });
    await userEvent.click(dialog.getByRole("button", { name: "Copy board" }));
    await waitFor(() => expect(window.location.hash).toBe("#/boards/5"));
  });

  it("archives the board", async () => {
    const dialog = await openSettings();
    server["PATCH /api/boards/1"] = () => ok();
    server["GET /api/boards/1"] = () => ok({ ...board, is_archived: true });
    await userEvent.click(dialog.getByRole("button", { name: "Archive board" }));
    expect(await screen.findByText(/this board is archived/i)).toBeInTheDocument();
    expect(dialog.getByRole("button", { name: "Restore board" })).toBeInTheDocument();
  });

  it.each([
    ["owner", "Delete board", "DELETE /api/boards/1"],
    ["editor", "Leave board", "DELETE /api/boards/1/members/user"],
  ] as const)("lets an %s use: %s", async (role, button, key) => {
    server[key] = () => ({ status: 204, body: null });
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const dialog = await openSettings({ role });
    await userEvent.click(dialog.getByRole("button", { name: button }));
    expect(bodiesOf(key)).toHaveLength(0);

    confirm.mockReturnValue(true);
    await userEvent.click(dialog.getByRole("button", { name: button }));
    await waitFor(() => expect(window.location.hash).toBe("#/"));
    expect(bodiesOf(key)).toHaveLength(1);
  });
});
