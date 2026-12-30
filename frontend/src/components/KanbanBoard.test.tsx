import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { KanbanBoard } from "@/components/KanbanBoard";
import { NO_FILTER } from "@/lib/kanban";
import { board as initialBoard } from "@/test/fixtures";

const onOpenCard = vi.fn();

const Board = (props: Partial<Parameters<typeof KanbanBoard>[0]>) => {
  const [board, setBoard] = useState(initialBoard);
  return (
    <KanbanBoard board={board} onBoardChange={setBoard} onOpenCard={onOpenCard} {...props} />
  );
};

const columns = () => screen.getAllByTestId(/^column-/);

describe("KanbanBoard", () => {
  it("renders five columns", () => {
    render(<Board />);
    expect(columns()).toHaveLength(5);
  });

  it("renames a column, and restores a blank title", async () => {
    render(<Board />);
    const title = () => within(columns()[0]).getByLabelText("Column title");
    await userEvent.clear(title());
    await userEvent.type(title(), "New Name{Enter}");
    expect(title()).toHaveValue("New Name");
    await userEvent.clear(title());
    await userEvent.tab();
    expect(title()).toHaveValue("New Name");
  });

  it("opens a card", async () => {
    render(<Board />);
    await userEvent.click(screen.getByRole("button", { name: /edit align roadmap/i }));
    expect(onOpenCard).toHaveBeenCalledWith("card-1");
  });

  it("adds a card, and removes it after confirmation", async () => {
    render(<Board />);
    const column = within(columns()[0]);
    await userEvent.click(column.getByRole("button", { name: /add a card/i }));
    await userEvent.type(column.getByPlaceholderText(/card title/i), "New card");
    await userEvent.type(column.getByPlaceholderText(/details/i), "Notes");
    await userEvent.click(column.getByRole("button", { name: /add card/i }));
    expect(column.getByText("New card")).toBeInTheDocument();

    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const remove = column.getByRole("button", { name: /delete new card/i });
    await userEvent.click(remove);
    expect(column.getByText("New card")).toBeInTheDocument();
    confirm.mockReturnValue(true);
    await userEvent.click(remove);
    expect(column.queryByText("New card")).not.toBeInTheDocument();
  });

  it("shows only cards that match the filter", () => {
    render(<Board filter={{ ...NO_FILTER, text: "roadmap" }} />);
    expect(screen.getAllByTestId(/^card-/)).toHaveLength(1);
    expect(within(columns()[0]).getByText("1 of 2 cards")).toBeInTheDocument();
    expect(within(columns()[1]).getByText("No matching cards")).toBeInTheDocument();
  });

  it("offers no changes when read only", () => {
    render(<Board isReadOnly />);
    expect(screen.queryByRole("button", { name: /move|delete|add|edit/i })).toBeNull();
    expect(screen.getAllByLabelText("Column title")[0]).toHaveAttribute("readonly");
    expect(screen.getAllByRole("button", { name: /^open/i })).toHaveLength(8);
  });
});
