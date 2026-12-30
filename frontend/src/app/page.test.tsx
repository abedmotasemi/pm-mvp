import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Home from "@/app/page";
import type { BoardContent } from "@/lib/kanban";
import { board, user } from "@/test/fixtures";
import { bodiesOf, fail, ok, saveOk, server } from "@/test/server";

const SAVE = "PUT /api/boards/1";

const firstTitle = () => screen.getAllByLabelText("Column title")[0];

const rename = async (title: string) => {
  await userEvent.clear(firstTitle());
  await userEvent.type(firstTitle(), `${title}{Enter}`);
};

const openBoard = async () => {
  window.location.hash = "#/boards/1";
  render(<Home />);
  await screen.findByRole("heading", { name: "My board" });
};

const signIn = async () => {
  await userEvent.type(await screen.findByLabelText("Username"), "user");
  await userEvent.type(screen.getByLabelText("Password"), "password");
  await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
};

describe("signing in and out", () => {
  beforeEach(() => {
    server["GET /api/session"] = () => ok({ authenticated: false, user: null, can_register: true });
  });

  it("shows the boards after signing in", async () => {
    render(<Home />);
    await signIn();
    expect(await screen.findByRole("link", { name: /my board/i })).toBeInTheDocument();
  });

  it.each([
    [fail(401, "Invalid username or password"), "Invalid username or password"],
    [fail(500), "Request failed with status 500"],
  ])("explains a login failure", async (reply, message) => {
    server["POST /api/login"] = () => reply;
    render(<Home />);
    await signIn();
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
  });

  it("creates an account and shows which field is invalid", async () => {
    server["POST /api/register"] = () => ({
      status: 422,
      body: { detail: [{ loc: ["body", "display_name"], msg: "is too long" }] },
    });
    render(<Home />);
    await userEvent.click(await screen.findByRole("button", { name: /new account/i }));
    await userEvent.type(screen.getByLabelText("Username"), "ann");
    await userEvent.type(screen.getByLabelText(/^password/i), "long-enough");
    await userEvent.type(screen.getByLabelText(/display name/i), "Ann");
    const submit = screen.getByRole("button", { name: "Create account" });
    await userEvent.click(submit);
    expect(await screen.findByRole("alert")).toHaveTextContent("display name: is too long");

    server["POST /api/register"] = () => ok({ authenticated: true, user });
    await userEvent.click(submit);
    expect(await screen.findByRole("heading", { name: "Boards" })).toBeInTheDocument();
    expect(bodiesOf("POST /api/register").at(-1)).toEqual({
      username: "ann",
      password: "long-enough",
      display_name: "Ann",
    });
  });

  it("does not offer registration when it is turned off", async () => {
    server["GET /api/session"] = () =>
      ok({ authenticated: false, user: null, can_register: false });
    render(<Home />);
    expect(await screen.findByText(/ask an administrator/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /new account/i })).not.toBeInTheDocument();
  });

  it("explains when the server cannot be reached", async () => {
    server["GET /api/session"] = () => {
      throw new TypeError("offline");
    };
    render(<Home />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/unable to reach the server/i);
  });
});

describe("logging out", () => {
  it("returns to sign in", async () => {
    await openBoard();
    await userEvent.click(screen.getByRole("button", { name: "Log out" }));
    expect(await screen.findByRole("heading", { name: "Sign in" })).toBeInTheDocument();
    expect(window.location.hash).toBe("#/");
  });

  it("stays signed in when it fails", async () => {
    server["POST /api/logout"] = () => fail(500);
    await openBoard();
    await userEvent.click(screen.getByRole("button", { name: "Log out" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/unable to log out/i);
    expect(screen.getByRole("heading", { name: "My board" })).toBeInTheDocument();
  });

  it("asks first when changes could not be saved", async () => {
    server[SAVE] = () => fail(500);
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    await openBoard();
    await rename("Unsaved");
    await userEvent.click(screen.getByRole("button", { name: "Log out" }));
    await waitFor(() => expect(confirm).toHaveBeenCalled());
    expect(bodiesOf("POST /api/logout")).toEqual([]);
  });
});

it("only shows user management to administrators", async () => {
  const { unmount } = render(<Home />);
  await screen.findByRole("heading", { name: "Boards" });
  expect(screen.queryByRole("link", { name: "Users" })).not.toBeInTheDocument();
  unmount();

  server["GET /api/session"] = () =>
    ok({ authenticated: true, user: { ...user, is_admin: true } });
  server["GET /api/users"] = () => ok([user]);
  render(<Home />);
  await userEvent.click(await screen.findByRole("link", { name: "Users" }));
  expect(await screen.findByRole("heading", { name: "Users" })).toBeInTheDocument();
});

it("lets the user retry when the board fails to load", async () => {
  server["GET /api/boards/1"] = () => fail(500);
  window.location.hash = "#/boards/1";
  render(<Home />);
  const retry = await screen.findByRole("button", { name: "Try again" });

  server["GET /api/boards/1"] = () => ok(board);
  await userEvent.click(retry);
  expect(await screen.findByRole("heading", { name: "My board" })).toBeInTheDocument();
});

describe("saving", () => {
  const savedBoards = () => bodiesOf(SAVE) as BoardContent[];

  it("keeps edits made during a slow save and saves them in order", async () => {
    let finishFirst = () => {};
    server[SAVE] = async (body) => {
      if (savedBoards().length === 1) {
        await new Promise<void>((resolve) => (finishFirst = resolve));
      }
      return saveOk(body);
    };
    await openBoard();
    await rename("First");
    await rename("Second");
    expect(savedBoards()).toHaveLength(1);

    await act(async () => finishFirst());

    await waitFor(() => expect(savedBoards()).toHaveLength(2));
    expect(savedBoards().map((saved) => saved.columns[0].title)).toEqual(["First", "Second"]);
    expect(savedBoards().map((saved) => saved.version)).toEqual([1, 2]);
    expect(firstTitle()).toHaveValue("Second");
  });

  it("keeps a failed edit and saves it on retry", async () => {
    server[SAVE] = () => fail(500);
    await openBoard();
    await rename("Kept");
    const alert = await screen.findByRole("alert");

    server[SAVE] = saveOk;
    await userEvent.click(within(alert).getByRole("button", { name: "Retry" }));

    await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
    expect(savedBoards().at(-1)?.columns[0].title).toBe("Kept");
    expect(firstTitle()).toHaveValue("Kept");
  });

  it("returns to sign in when the session has expired", async () => {
    server[SAVE] = () => fail(401);
    await openBoard();
    await rename("Anything");
    expect(await screen.findByRole("heading", { name: "Sign in" })).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(/session has expired/i);
  });

  it("merges its edit with a change someone else saved first", async () => {
    await openBoard();
    const columns = board.columns.map((column, index) =>
      index === 1 ? { ...column, title: "Theirs" } : column
    );
    server["GET /api/boards/1"] = () => ok({ ...board, columns, version: 5 });
    server[SAVE] = (body) => ((body as BoardContent).version >= 5 ? saveOk(body) : fail(409));
    await rename("Mine");

    await waitFor(() => expect(savedBoards()).toHaveLength(2));
    const titles = savedBoards()[1].columns.map((column) => column.title);
    expect(titles.slice(0, 2)).toEqual(["Mine", "Theirs"]);
    expect(screen.getAllByLabelText("Column title")[1]).toHaveValue("Theirs");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    // The next edit builds on the merged version.
    await rename("Mine again");
    await waitFor(() => expect(savedBoards()).toHaveLength(3));
    expect(savedBoards()[2].version).toBe(6);
  });

  it("stops retrying when every save conflicts, and keeps the edit", async () => {
    server[SAVE] = () => fail(409);
    await openBoard();
    await rename("Kept");
    expect(await screen.findByRole("alert")).toHaveTextContent(/unable to save/i);
    expect(firstTitle()).toHaveValue("Kept");
    expect(savedBoards()).toHaveLength(6);
  });
});

describe("returning to the window", () => {
  const changedElsewhere = () => ok({ ...board, name: "Changed elsewhere", version: 2 });

  it("shows changes made by others", async () => {
    await openBoard();
    server["GET /api/boards/1"] = changedElsewhere;
    act(() => void window.dispatchEvent(new Event("focus")));
    expect(await screen.findByRole("heading", { name: "Changed elsewhere" })).toBeInTheDocument();
  });

  it("does not replace unsaved edits", async () => {
    server[SAVE] = () => fail(500);
    await openBoard();
    await rename("Kept");
    await screen.findByRole("alert");
    server["GET /api/boards/1"] = changedElsewhere;
    await act(async () => void window.dispatchEvent(new Event("focus")));
    expect(firstTitle()).toHaveValue("Kept");
    expect(bodiesOf("GET /api/boards/1")).toHaveLength(1);
  });
});

it("locks the board during a chat and shows the updated board", async () => {
  let reply = () => {};
  server["POST /api/boards/1/chat"] = async () => {
    await new Promise<void>((resolve) => (reply = resolve));
    const cards = {
      ...board.cards,
      "card-1": { ...board.cards["card-1"], title: "Changed by AI" },
    };
    return ok({
      assistant_message: "Renamed it",
      operations: [],
      board: { ...board, cards, version: 2 },
    });
  };
  await openBoard();
  await userEvent.type(screen.getByLabelText(/message to the ai/i), "Rename card-1");
  await userEvent.click(screen.getByRole("button", { name: "Send" }));
  const columns = screen.getByLabelText("Board");
  await waitFor(() => expect(columns).toHaveAttribute("inert"));

  await act(async () => reply());
  expect(await screen.findByText("Changed by AI")).toBeInTheDocument();
  expect(screen.getByText("Renamed it")).toBeInTheDocument();
  expect(columns).not.toHaveAttribute("inert");
});
