import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AccountView } from "@/components/AccountView";
import { BoardsView } from "@/components/BoardsView";
import { MyWorkView } from "@/components/MyWorkView";
import { UsersView } from "@/components/UsersView";
import { newCard } from "@/lib/kanban";
import { board, summary, user } from "@/test/fixtures";
import { bodiesOf, fail, ok, server } from "@/test/server";

describe("BoardsView", () => {
  it("shows progress, and archived boards separately", async () => {
    server["GET /api/boards"] = () =>
      ok([summary, { ...summary, id: 2, name: "Old", is_archived: true, role: "viewer" }]);
    render(<BoardsView />);
    expect(await screen.findByText(/2 of 8 cards done · 2 members/)).toBeInTheDocument();
    expect(screen.queryByText("Old")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Show archived (1)" }));
    expect(screen.getByRole("link", { name: /old/i })).toHaveAttribute("href", "#/boards/2");
    expect(screen.queryByText("My board")).not.toBeInTheDocument();
  });

  it("creates a board and opens it", async () => {
    server["POST /api/boards"] = () => ok({ ...board, id: 9 });
    render(<BoardsView />);
    await userEvent.click(await screen.findByRole("button", { name: "New board" }));
    await userEvent.type(screen.getByLabelText("Name"), "Launch");
    await userEvent.click(screen.getByRole("button", { name: "Create board" }));
    await waitFor(() => expect(window.location.hash).toBe("#/boards/9"));
    expect(bodiesOf("POST /api/boards")).toEqual([{ name: "Launch", description: "" }]);
  });

  it("searches the cards of all boards", async () => {
    const key = "GET /api/search?q=a%26b";
    server[key] = () => ok([]);
    render(<BoardsView />);
    await userEvent.type(await screen.findByLabelText("Search all boards"), "a&b");
    await userEvent.click(screen.getByRole("button", { name: "Search" }));
    expect(await screen.findByText("No cards match.")).toBeInTheDocument();

    server[key] = () =>
      ok([
        {
          board_id: 3,
          board_name: "Launch",
          column_title: "Review",
          is_done: false,
          card: newCard("card-5", "Found it", ""),
        },
      ]);
    await userEvent.click(screen.getByRole("button", { name: "Search" }));
    const link = await screen.findByRole("link", { name: "Found it" });
    expect(link).toHaveAttribute("href", "#/boards/3/card-5");
  });

  it("can retry loading", async () => {
    server["GET /api/boards"] = () => fail(500);
    render(<BoardsView />);
    const retry = await screen.findByRole("button", { name: "Try again" });
    server["GET /api/boards"] = () => ok([]);
    await userEvent.click(retry);
    expect(await screen.findByText("There are no boards here.")).toBeInTheDocument();
  });
});

describe("MyWorkView", () => {
  const task = (id: string, due_date: string | null, is_done = false) => ({
    board_id: 3,
    board_name: "Launch",
    column_title: "Review",
    is_done,
    card: { ...newCard(id, id, ""), due_date },
  });

  it("groups cards and sorts them by due date", async () => {
    server["GET /api/tasks"] = () =>
      ok([
        task("no-date", null),
        task("later", "2999-01-02"),
        task("sooner", "2999-01-01"),
        task("late", "2020-01-01"),
        task("finished", "2020-01-01", true),
      ]);
    render(<MyWorkView />);
    const links = await screen.findAllByRole("link");
    expect(links.map((link) => link.textContent)).toEqual([
      "late",
      "sooner",
      "later",
      "no-date",
      "finished",
    ]);
    expect(links[0]).toHaveAttribute("href", "#/boards/3/late");
    expect(screen.getByRole("heading", { name: "Overdue (1)" })).toBeInTheDocument();
  });

  it("explains an empty list", async () => {
    render(<MyWorkView />);
    expect(await screen.findByText(/nothing is assigned to you/i)).toBeInTheDocument();
  });
});

describe("AccountView", () => {
  it("changes the display name", async () => {
    const onUserChange = vi.fn();
    const renamed = { ...user, display_name: "Samantha" };
    server["PATCH /api/account"] = () => ok(renamed);
    render(<AccountView user={user} onUserChange={onUserChange} />);
    await userEvent.clear(screen.getByLabelText("Display name"));
    await userEvent.type(screen.getByLabelText("Display name"), "Samantha");
    await userEvent.click(screen.getByRole("button", { name: "Save name" }));
    await waitFor(() => expect(onUserChange).toHaveBeenCalledWith(renamed));
  });

  it("changes the password", async () => {
    const key = "POST /api/account/password";
    server[key] = () => fail(422, "Your current password is not correct");
    render(<AccountView user={user} onUserChange={() => {}} />);
    await userEvent.type(screen.getByLabelText("Current password"), "password");
    await userEvent.type(screen.getByLabelText(/^new password/i), "new-password");
    const submit = screen.getByRole("button", { name: "Change password" });
    await userEvent.click(submit);
    expect(await screen.findByRole("alert")).toHaveTextContent("not correct");

    server[key] = () => ({ status: 204, body: null });
    await userEvent.click(submit);
    expect(await screen.findByRole("status")).toHaveTextContent("Password changed");
    expect(screen.getByLabelText("Current password")).toHaveValue("");
    expect(bodiesOf(key).at(-1)).toEqual({
      current_password: "password",
      new_password: "new-password",
    });
  });
});

describe("UsersView", () => {
  const ann = { ...user, id: 2, username: "ann", display_name: "Ann Lee" };
  const row = () => within(screen.getByRole("listitem", { name: "ann" }));

  beforeEach(() => {
    server["GET /api/users"] = () => ok([ann, user]);
  });

  it("adds a user", async () => {
    server["POST /api/users"] = () => ok(ann);
    render(<UsersView currentUser={user} />);
    await userEvent.type(await screen.findByLabelText("Username"), "ann");
    await userEvent.type(screen.getByLabelText("Initial password"), "long-enough");
    await userEvent.click(screen.getByLabelText("Administrator"));
    await userEvent.click(screen.getByRole("button", { name: "Add user" }));
    await waitFor(() => expect(screen.getByLabelText("Username")).toHaveValue(""));
    expect(bodiesOf("POST /api/users")).toEqual([
      { username: "ann", password: "long-enough", display_name: "", is_admin: true },
    ]);
  });

  it("changes access and resets a password", async () => {
    const key = "PATCH /api/users/ann";
    server[key] = () => ok(ann);
    render(<UsersView currentUser={user} />);
    await screen.findByRole("listitem", { name: "ann" });
    await userEvent.click(row().getByRole("button", { name: "Make admin" }));
    await userEvent.click(row().getByRole("button", { name: "Deactivate" }));
    await userEvent.click(row().getByRole("button", { name: "Reset password" }));
    await userEvent.type(row().getByLabelText("New password for ann"), "reset-password");
    await userEvent.click(row().getByRole("button", { name: "Set password" }));
    await waitFor(() => expect(row().queryByLabelText(/new password/i)).toBeNull());
    expect(bodiesOf(key)).toEqual([
      { is_admin: true },
      { is_active: false },
      { password: "reset-password" },
    ]);
  });

  it("does not offer changes to your own account", async () => {
    render(<UsersView currentUser={user} />);
    const self = within(await screen.findByRole("listitem", { name: "user" }));
    expect(self.queryByRole("button")).not.toBeInTheDocument();
  });
});
