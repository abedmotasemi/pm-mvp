import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { KanbanBoard } from "@/components/KanbanBoard";
import { initialData } from "@/lib/kanban";

const renderBoard = () => {
  let boardState = structuredClone(initialData);
  const onBoardChange = (nextBoard: typeof initialData) => {
    boardState = nextBoard;
    rerender(
      <KanbanBoard board={boardState} onBoardChange={onBoardChange} />
    );
  };

  const { rerender } = render(
    <KanbanBoard board={boardState} onBoardChange={onBoardChange} />
  );

  return { rerender };
};

const getFirstColumn = () => screen.getAllByTestId(/column-/i)[0];

describe("KanbanBoard", () => {
  it("renders five columns", () => {
    renderBoard();
    expect(screen.getAllByTestId(/column-/i)).toHaveLength(5);
  });

  it("renames a column", async () => {
    renderBoard();
    const column = getFirstColumn();
    const input = within(column).getByLabelText("Column title");
    await userEvent.clear(input);
    await userEvent.type(input, "New Name{Enter}");
    expect(within(column).getByLabelText("Column title")).toHaveValue("New Name");
  });

  it("restores a blank column title", async () => {
    renderBoard();
    const input = within(getFirstColumn()).getByLabelText("Column title");
    await userEvent.clear(input);
    await userEvent.tab();
    expect(input).toHaveValue("Backlog");
  });

  it("edits a card", async () => {
    renderBoard();
    const card = screen.getByTestId("card-card-1");
    await userEvent.click(within(card).getByRole("button", { name: /^edit/i }));
    const title = within(card).getByLabelText("Edit title");
    await userEvent.clear(title);
    await userEvent.type(title, "Edited title");
    await userEvent.click(within(card).getByRole("button", { name: "Save" }));
    expect(within(card).getByText("Edited title")).toBeInTheDocument();
    expect(within(card).getByText(/quarterly themes/i)).toBeInTheDocument();
  });

  it("keeps a card when removal is not confirmed", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(false);
    renderBoard();
    await userEvent.click(screen.getByRole("button", { name: /delete align roadmap/i }));
    expect(screen.getByTestId("card-card-1")).toBeInTheDocument();
  });

  it("adds and removes a card", async () => {
    renderBoard();
    const column = getFirstColumn();
    const addButton = within(column).getByRole("button", {
      name: /add a card/i,
    });
    await userEvent.click(addButton);

    const titleInput = within(column).getByPlaceholderText(/card title/i);
    await userEvent.type(titleInput, "New card");
    const detailsInput = within(column).getByPlaceholderText(/details/i);
    await userEvent.type(detailsInput, "Notes");

    await userEvent.click(within(column).getByRole("button", { name: /add card/i }));

    expect(within(column).getByText("New card")).toBeInTheDocument();

    const deleteButton = within(column).getByRole("button", {
      name: /delete new card/i,
    });
    vi.spyOn(window, "confirm").mockReturnValue(true);
    await userEvent.click(deleteButton);

    expect(within(column).queryByText("New card")).not.toBeInTheDocument();
  });
});
