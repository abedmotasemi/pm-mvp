import { useSyncExternalStore } from "react";

// The app is one static page, so the current view is kept in the URL hash.
export type Route =
  | { view: "boards" | "my-work" | "account" | "users" }
  | { view: "board"; boardId: number; cardId: string | null };

export const boardHref = (boardId: number, cardId?: string) =>
  `#/boards/${boardId}${cardId ? `/${encodeURIComponent(cardId)}` : ""}`;

const decode = (text: string) => {
  try {
    return decodeURIComponent(text);
  } catch {
    return null;
  }
};

export const parseRoute = (hash: string): Route => {
  const [view, id, cardId] = hash.replace(/^#\/?/, "").split("/");
  if (view === "boards" && /^\d+$/.test(id ?? "")) {
    return {
      view: "board",
      boardId: Number(id),
      cardId: cardId ? decode(cardId) : null,
    };
  }
  if (view === "my-work" || view === "account" || view === "users") {
    return { view };
  }
  return { view: "boards" };
};

export const navigate = (hash: string) => {
  window.location.hash = hash;
};

const subscribe = (onChange: () => void) => {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
};

export const useRoute = () =>
  parseRoute(
    useSyncExternalStore(
      subscribe,
      () => window.location.hash,
      () => ""
    )
  );
