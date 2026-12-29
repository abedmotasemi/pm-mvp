import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AIChat } from "@/components/AIChat";

const send = async (text: string) => {
  await userEvent.type(screen.getByLabelText(/message to the ai/i), text);
  await userEvent.click(screen.getByRole("button", { name: /send/i }));
};

describe("AIChat", () => {
  it("shows the reply and sends earlier messages as history", async () => {
    const onSend = vi.fn().mockResolvedValue("Done");
    render(<AIChat onSend={onSend} />);

    await send("Add a card");
    expect(await screen.findByText("Done")).toBeInTheDocument();
    expect(onSend).toHaveBeenCalledWith("Add a card", []);

    await send("Move it");
    expect(onSend).toHaveBeenLastCalledWith("Move it", [
      { role: "user", content: "Add a card" },
      { role: "assistant", content: "Done" },
    ]);
  });

  it("shows an error when the request fails", async () => {
    render(<AIChat onSend={vi.fn().mockRejectedValue(new Error("No credits"))} />);
    await send("Hello");
    expect(await screen.findByRole("alert")).toHaveTextContent("No credits");
  });
});
