import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";

import { AIChatSidebar } from "@/components/AIChatSidebar";
import type { BoardData } from "@/lib/kanban";
import { requestBoardChat } from "@/lib/api";

vi.mock("@/lib/api", async () => {
	const actual = await vi.importActual<typeof import("@/lib/api")>("@/lib/api");
	return {
		...actual,
		requestBoardChat: vi.fn(),
	};
});

const requestBoardChatMock = vi.mocked(requestBoardChat);

const boardStub: BoardData = {
	columns: [{ id: "col-backlog", title: "Backlog", cardIds: ["card-1"] }],
	cards: {
		"card-1": {
			id: "card-1",
			title: "Demo",
			details: "Demo details",
		},
	},
};

describe("AIChatSidebar", () => {
	it("submits prompt and appends assistant response", async () => {
		const onBoardUpdated = vi.fn();
		requestBoardChatMock.mockResolvedValue({
			assistant_message: "Done",
			operations: [],
			board: boardStub,
		});

		render(<AIChatSidebar onBoardUpdated={onBoardUpdated} />);

		await userEvent.type(screen.getByPlaceholderText(/move card-1/i), "Add a card");
		await userEvent.click(screen.getByRole("button", { name: /send/i }));

		expect(await screen.findByText("Done")).toBeInTheDocument();
		expect(onBoardUpdated).toHaveBeenCalledWith(boardStub);
	});
});
