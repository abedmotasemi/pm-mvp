import type { BoardData } from "@/lib/kanban";

type SessionResponse = {
	authenticated: boolean;
	username?: string;
};

const withCreds: RequestInit = {
	credentials: "include",
};

const parseResponse = async <T>(response: Response): Promise<T> => {
	if (!response.ok) {
		throw new Error(`Request failed with status ${response.status}`);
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
