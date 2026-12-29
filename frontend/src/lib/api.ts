import type { BoardData } from "@/lib/kanban";

type SessionResponse = {
	authenticated: boolean;
	username?: string;
};

export type BoardChatHistoryMessage = {
	role: "user" | "assistant";
	content: string;
};

export type BoardChatResponse = {
	assistant_message: string;
	operations: unknown[];
	board: BoardData;
};

export class ApiError extends Error {
	constructor(
		message: string,
		readonly status: number
	) {
		super(message);
	}
}

const withCreds: RequestInit = {
	credentials: "include",
};

const parseResponse = async <T>(response: Response): Promise<T> => {
	if (!response.ok) {
		let detail = "";
		try {
			const payload = (await response.json()) as { detail?: string };
			if (typeof payload.detail === "string") {
				detail = payload.detail;
			}
		} catch {
			detail = "";
		}

		throw new ApiError(
			detail || `Request failed with status ${response.status}`,
			response.status
		);
	}
	return (await response.json()) as T;
};

export const fetchSession = async (): Promise<SessionResponse> => {
	const response = await fetch("/api/session", withCreds);
	return parseResponse<SessionResponse>(response);
};

export const loginRequest = async (
	username: string,
	password: string
): Promise<SessionResponse> => {
	const response = await fetch("/api/login", {
		...withCreds,
		method: "POST",
		headers: {
			"Content-Type": "application/json",
		},
		body: JSON.stringify({ username, password }),
	});

	return parseResponse<SessionResponse>(response);
};

export const logoutRequest = async (): Promise<{ authenticated: boolean }> => {
	const response = await fetch("/api/logout", {
		...withCreds,
		method: "POST",
	});

	return parseResponse<{ authenticated: boolean }>(response);
};

export const fetchBoard = async (): Promise<BoardData> => {
	const response = await fetch("/api/board", withCreds);
	return parseResponse<BoardData>(response);
};

export const saveBoard = async (board: BoardData): Promise<BoardData> => {
	const response = await fetch("/api/board", {
		...withCreds,
		method: "PUT",
		headers: {
			"Content-Type": "application/json",
		},
		body: JSON.stringify(board),
	});

	return parseResponse<BoardData>(response);
};

export const requestBoardChat = async (
	question: string,
	history: BoardChatHistoryMessage[]
): Promise<BoardChatResponse> => {
	const response = await fetch("/api/ai/board-chat", {
		...withCreds,
		method: "POST",
		headers: {
			"Content-Type": "application/json",
		},
		body: JSON.stringify({ question, history }),
	});

	return parseResponse<BoardChatResponse>(response);
};
