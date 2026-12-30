import type { BoardContent, BoardData, Card, Member, Role } from "@/lib/kanban";

export type User = {
  id: number;
  username: string;
  display_name: string;
  is_admin: boolean;
  is_active: boolean;
  created_at: string;
};

export type BoardSummary = {
  id: number;
  name: string;
  description: string;
  is_archived: boolean;
  role: Role;
  owner: string;
  member_count: number;
  card_count: number;
  done_count: number;
  updated_at: string;
};

export type Task = {
  board_id: number;
  board_name: string;
  column_title: string;
  is_done: boolean;
  card: Card;
};

export type Activity = { id: number; author: string; message: string; created_at: string };

export type Comment = {
  id: number;
  username: string;
  author: string;
  body: string;
  created_at: string;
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

type Session = { authenticated: boolean; user: User | null; can_register: boolean };

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
  }
}

export const errorMessage = (error: unknown) =>
  error instanceof ApiError
    ? error.message
    : "Unable to reach the server. Please try again.";

let handleSessionExpired: (() => void) | null = null;

/** Sets what to do when any request finds that the user is no longer signed in. */
export const onSessionExpired = (handler: (() => void) | null) => {
  handleSessionExpired = handler;
};

const LOGIN_PATH = "/api/login";

const readError = async (response: Response) => {
  const payload: unknown = await response.json().catch(() => null);
  const detail = (payload as { detail?: unknown } | null)?.detail;
  if (typeof detail === "string") {
    return detail;
  }
  // FastAPI reports invalid fields as a list.
  if (Array.isArray(detail) && detail[0]?.loc && detail[0]?.msg) {
    return `${String(detail[0].loc.at(-1)).replaceAll("_", " ")}: ${detail[0].msg}`;
  }
  return `Request failed with status ${response.status}`;
};

const request = async <T>(method: string, path: string, body?: unknown): Promise<T> => {
  const response = await fetch(path, {
    method,
    credentials: "include",
    ...(body === undefined
      ? {}
      : {
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }),
  });
  if (!response.ok) {
    if (response.status === 401 && path !== LOGIN_PATH) {
      handleSessionExpired?.();
    }
    throw new ApiError(await readError(response), response.status);
  }
  return (response.status === 204 ? undefined : await response.json()) as T;
};

const boardPath = (boardId: number, path = "") => `/api/boards/${boardId}${path}`;
const cardPath = (boardId: number, cardId: string) =>
  boardPath(boardId, `/cards/${encodeURIComponent(cardId)}/comments`);

// Account
export const fetchSession = () => request<Session>("GET", "/api/session");
export const login = (username: string, password: string) =>
  request<Session>("POST", LOGIN_PATH, { username, password });
export const register = (username: string, password: string, display_name: string) =>
  request<Session>("POST", "/api/register", { username, password, display_name });
export const logout = () => request<Session>("POST", "/api/logout");
export const updateDisplayName = (display_name: string) =>
  request<User>("PATCH", "/api/account", { display_name });
export const changePassword = (current_password: string, new_password: string) =>
  request<void>("POST", "/api/account/password", { current_password, new_password });

// User management
export const fetchUsers = () => request<User[]>("GET", "/api/users");
export const createUser = (user: {
  username: string;
  password: string;
  display_name: string;
  is_admin: boolean;
}) => request<User>("POST", "/api/users", user);
export const updateUser = (
  username: string,
  changes: { is_admin?: boolean; is_active?: boolean; password?: string }
) => request<User>("PATCH", `/api/users/${encodeURIComponent(username)}`, changes);

// Boards
export const fetchBoards = () => request<BoardSummary[]>("GET", "/api/boards");
export const createBoard = (name: string, description: string) =>
  request<BoardData>("POST", "/api/boards", { name, description });
export const fetchBoard = (boardId: number) => request<BoardData>("GET", boardPath(boardId));
export const saveBoard = (boardId: number, { version, columns, cards }: BoardContent) =>
  request<BoardData>("PUT", boardPath(boardId), { version, columns, cards });
export const updateBoardSettings = (
  boardId: number,
  changes: { name?: string; description?: string; is_archived?: boolean }
) => request<BoardData>("PATCH", boardPath(boardId), changes);
export const copyBoard = (boardId: number) =>
  request<BoardData>("POST", boardPath(boardId, "/copy"));
export const deleteBoard = (boardId: number) => request<void>("DELETE", boardPath(boardId));
export const setMember = (boardId: number, username: string, role: Role) =>
  request<Member[]>("PUT", boardPath(boardId, `/members/${encodeURIComponent(username)}`), {
    role,
  });
export const removeMember = (boardId: number, username: string) =>
  request<void>("DELETE", boardPath(boardId, `/members/${encodeURIComponent(username)}`));
export const fetchActivity = (boardId: number) =>
  request<Activity[]>("GET", boardPath(boardId, "/activity"));
export const transferOwnership = (boardId: number, username: string) =>
  request<void>("PUT", boardPath(boardId, "/owner"), { username });
export const searchCards = (text: string) =>
  request<Task[]>("GET", `/api/search?q=${encodeURIComponent(text)}`);
export const fetchTasks = () => request<Task[]>("GET", "/api/tasks");

// Comments
export const fetchComments = (boardId: number, cardId: string) =>
  request<Comment[]>("GET", cardPath(boardId, cardId));
export const addComment = (boardId: number, cardId: string, body: string) =>
  request<Comment>("POST", cardPath(boardId, cardId), { body });
export const deleteComment = (boardId: number, commentId: number) =>
  request<void>("DELETE", boardPath(boardId, `/comments/${commentId}`));

// AI
export const requestBoardChat = (
  boardId: number,
  question: string,
  history: BoardChatHistoryMessage[]
) => request<BoardChatResponse>("POST", boardPath(boardId, "/chat"), { question, history });
