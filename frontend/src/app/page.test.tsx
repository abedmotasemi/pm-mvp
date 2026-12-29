import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Home from "@/app/page";
import { initialData, type BoardData } from "@/lib/kanban";

type Reply = { status: number; body: unknown };
type Handler = (body: unknown) => Reply | Promise<Reply>;

const ok = (body: unknown): Reply => ({ status: 200, body });
const fail = (status: number): Reply => ({ status, body: {} });

const saveOk: Handler = (body) => {
  const board = body as BoardData;
  return ok({ ...board, version: board.version + 1 });
};

let handlers: Record<string, Handler>;

beforeEach(() => {
  handlers = {
    "GET /api/session": () => ok({ authenticated: true, username: "user" }),
    "GET /api/board": () => ok(initialData),
    "PUT /api/board": saveOk,
    "POST /api/login": () => ok({ authenticated: true }),
    "POST /api/logout": () => ok({ authenticated: false }),
  };
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    const body = init.body ? JSON.parse(init.body as string) : undefined;
    const reply = await handlers[`${init.method ?? "GET"} ${url}`](body);
    return new Response(JSON.stringify(reply.body), { status: reply.status });
  });
});

afterEach(() => vi.unstubAllGlobals());

const firstTitle = () => screen.getAllByLabelText("Column title")[0];

const rename = async (title: string) => {
  await userEvent.clear(firstTitle());
  await userEvent.type(firstTitle(), `${title}{Enter}`);
};

const openBoard = async () => {
  render(<Home />);
  await screen.findByRole("heading", { name: "Kanban Studio" });
};

const signIn = async () => {
  await userEvent.type(await screen.findByLabelText("Username"), "user");
  await userEvent.type(screen.getByLabelText("Password"), "password");
  await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
};

describe("signing in and out", () => {
  beforeEach(() => {
    handlers["GET /api/session"] = () => ok({ authenticated: false });
  });

  it("shows the board after signing in", async () => {
    render(<Home />);
    await signIn();
    expect(await screen.findByRole("heading", { name: "Kanban Studio" })).toBeInTheDocument();
  });

  it.each([
    [401, /invalid credentials/i],
    [500, /unable to sign in/i],
  ])("explains a %i login failure", async (status, message) => {
    handlers["POST /api/login"] = () => fail(status);
    render(<Home />);
    await signIn();
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
  });
});

it("stays signed in when logging out fails", async () => {
  handlers["POST /api/logout"] = () => fail(500);
  await openBoard();
  await userEvent.click(screen.getByRole("button", { name: "Log out" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(/unable to log out/i);
  expect(screen.getByRole("heading", { name: "Kanban Studio" })).toBeInTheDocument();
});

it("lets the user retry when the board fails to load", async () => {
  handlers["GET /api/board"] = () => fail(500);
  render(<Home />);
  const retry = await screen.findByRole("button", { name: "Try again" });
  expect(screen.queryByText("Loading board...")).not.toBeInTheDocument();

  handlers["GET /api/board"] = () => ok(initialData);
  await userEvent.click(retry);
  expect(await screen.findByRole("heading", { name: "Kanban Studio" })).toBeInTheDocument();
});

describe("saving", () => {
  it("keeps edits made during a slow save and saves them in order", async () => {
    const saves: BoardData[] = [];
    let finishFirst = () => {};
    handlers["PUT /api/board"] = async (body) => {
      saves.push(body as BoardData);
      if (saves.length === 1) {
        await new Promise<void>((resolve) => (finishFirst = resolve));
      }
      return saveOk(body);
    };
    await openBoard();
    await rename("First");
    await rename("Second");
    expect(saves).toHaveLength(1);

    await act(async () => finishFirst());

    await waitFor(() => expect(saves).toHaveLength(2));
    expect(saves.map((board) => board.columns[0].title)).toEqual(["First", "Second"]);
    expect(saves.map((board) => board.version)).toEqual([1, 2]);
    expect(firstTitle()).toHaveValue("Second");
  });

  it("keeps a failed edit and saves it on retry", async () => {
    handlers["PUT /api/board"] = () => fail(500);
    await openBoard();
    await rename("Kept");
    const alert = await screen.findByRole("alert");

    const save = vi.fn(saveOk);
    handlers["PUT /api/board"] = save;
    await userEvent.click(within(alert).getByRole("button", { name: "Retry" }));

    await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
    expect((save.mock.calls[0][0] as BoardData).columns[0].title).toBe("Kept");
    expect(firstTitle()).toHaveValue("Kept");
  });

  it("returns to sign in when the session has expired", async () => {
    handlers["PUT /api/board"] = () => fail(401);
    await openBoard();
    await rename("Anything");
    expect(await screen.findByRole("heading", { name: "Sign in" })).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(/session has expired/i);
  });

  it("loads the latest board after a conflict", async () => {
    handlers["PUT /api/board"] = () => fail(409);
    await openBoard();
    const columns = initialData.columns.map((column, index) =>
      index === 0 ? { ...column, title: "From other window" } : column
    );
    handlers["GET /api/board"] = () => ok({ ...initialData, columns, version: 5 });
    await rename("Mine");
    expect(await screen.findByRole("alert")).toHaveTextContent(/another window/i);
    expect(firstTitle()).toHaveValue("From other window");
  });
});

it("locks the board during a chat and shows the updated board", async () => {
  let reply = () => {};
  handlers["POST /api/ai/board-chat"] = async () => {
    await new Promise<void>((resolve) => (reply = resolve));
    const cards = {
      ...initialData.cards,
      "card-1": { ...initialData.cards["card-1"], title: "Changed by AI" },
    };
    return ok({
      assistant_message: "Renamed it",
      operations: [],
      board: { ...initialData, cards, version: 2 },
    });
  };
  await openBoard();
  await userEvent.type(screen.getByLabelText(/message to the ai/i), "Rename card-1");
  await userEvent.click(screen.getByRole("button", { name: "Send" }));
  const board = screen.getByTestId("column-col-backlog").parentElement;
  await waitFor(() => expect(board).toHaveAttribute("inert"));

  await act(async () => reply());
  expect(await screen.findByText("Changed by AI")).toBeInTheDocument();
  expect(screen.getByText("Renamed it")).toBeInTheDocument();
  expect(board).not.toHaveAttribute("inert");
});
