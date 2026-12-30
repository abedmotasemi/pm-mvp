import { board, summary, user } from "@/test/fixtures";
import type { BoardContent } from "@/lib/kanban";

type Reply = { status: number; body: unknown };
type Handler = (body: unknown) => Reply | Promise<Reply>;

export const ok = (body: unknown = null): Reply => ({ status: 200, body });
export const fail = (status: number, detail?: string): Reply => ({ status, body: { detail } });

export const saveOk: Handler = (body) => {
  const content = body as BoardContent;
  return ok({ ...board, ...content, version: content.version + 1 });
};

/** A fake backend. Tests replace handlers, which are keyed by method and path. */
export let server: Record<string, Handler>;
/** Every request since the test began. */
export let requests: { key: string; body: unknown }[];

beforeEach(() => {
  requests = [];
  server = {
    "GET /api/session": () => ok({ authenticated: true, user, can_register: true }),
    "POST /api/login": () => ok({ authenticated: true, user, can_register: true }),
    "POST /api/logout": () => ok({ authenticated: false, user: null, can_register: true }),
    "GET /api/boards": () => ok([summary]),
    "GET /api/boards/1": () => ok(board),
    "PUT /api/boards/1": saveOk,
    "GET /api/boards/1/activity": () => ok([]),
    "GET /api/tasks": () => ok([]),
  };
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    const key = `${init.method ?? "GET"} ${url}`;
    const body = init.body ? JSON.parse(init.body as string) : undefined;
    requests.push({ key, body });
    const handler = server[key];
    if (!handler && key.endsWith("/comments")) {
      return new Response("[]");
    }
    if (!handler) {
      throw new Error(`No handler for ${key}`);
    }
    const reply = await handler(body);
    return new Response(reply.status === 204 ? null : JSON.stringify(reply.body), {
      status: reply.status,
    });
  });
  window.location.hash = "";
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

export const bodiesOf = (key: string) =>
  requests.filter((request) => request.key === key).map((request) => request.body);
