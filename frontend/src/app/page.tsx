"use client";

import { FormEvent, useEffect, useState } from "react";
import { AIChatSidebar } from "@/components/AIChatSidebar";
import { KanbanBoard } from "@/components/KanbanBoard";
import {
  fetchBoard,
  fetchSession,
  loginRequest,
  logoutRequest,
  saveBoard,
} from "@/lib/api";
import { type BoardData } from "@/lib/kanban";

export default function Home() {
  const [isLoading, setIsLoading] = useState(true);
  const [isBoardLoading, setIsBoardLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [board, setBoard] = useState<BoardData | null>(null);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [boardError, setBoardError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    const loadSession = async () => {
      try {
        const data = await fetchSession();
        setIsAuthenticated(Boolean(data.authenticated));
      } catch {
        setAuthError("Unable to reach the server. Please try again.");
      } finally {
        setIsLoading(false);
      }
    };

    void loadSession();
  }, []);

  useEffect(() => {
    if (!isAuthenticated) {
      setBoard(null);
      return;
    }

    const loadBoard = async () => {
      setIsBoardLoading(true);
      setBoardError(null);
      try {
        const nextBoard = await fetchBoard();
        setBoard(nextBoard);
      } catch {
        setBoardError("Unable to load board data. Please refresh.");
      } finally {
        setIsBoardLoading(false);
      }
    };

    void loadBoard();
  }, [isAuthenticated]);

  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAuthError(null);

    try {
      await loginRequest(username, password);
      setIsAuthenticated(true);
      setUsername("");
      setPassword("");
    } catch {
      setAuthError("Invalid credentials. Use user / password.");
    }
  };

  const handleLogout = async () => {
    setAuthError(null);
    setBoardError(null);
    setSaveError(null);
    try {
      await logoutRequest();
    } finally {
      setIsAuthenticated(false);
    }
  };

  const handleBoardChange = async (nextBoard: BoardData) => {
    setBoard(nextBoard);
    setSaveError(null);
    setIsSaving(true);

    try {
      const savedBoard = await saveBoard(nextBoard);
      setBoard(savedBoard);
    } catch {
      setSaveError("Unable to save changes right now.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleBoardUpdatedFromAI = (nextBoard: BoardData) => {
    setBoard(nextBoard);
    setSaveError(null);
    setBoardError(null);
  };

  if (isLoading) {
    return (
      <main className="mx-auto flex min-h-screen max-w-3xl items-center justify-center px-6">
        <p className="text-sm font-medium text-[var(--gray-text)]">Loading session...</p>
      </main>
    );
  }

  if (!isAuthenticated) {
    return (
      <main className="mx-auto flex min-h-screen max-w-3xl items-center justify-center px-6">
        <section className="w-full max-w-md rounded-3xl border border-[var(--stroke)] bg-white/90 p-8 shadow-[var(--shadow)] backdrop-blur">
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-[var(--gray-text)]">
            PM MVP
          </p>
          <h1 className="mt-3 font-display text-3xl font-semibold text-[var(--navy-dark)]">
            Sign in
          </h1>
          <p className="mt-2 text-sm text-[var(--gray-text)]">
            Use username user and password password to access the board.
          </p>

          <form className="mt-6 space-y-4" onSubmit={handleLogin}>
            <label className="block text-sm font-medium text-[var(--navy-dark)]" htmlFor="username">
              Username
            </label>
            <input
              id="username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              className="mt-1 w-full rounded-xl border border-[var(--stroke)] px-4 py-2 text-sm outline-none ring-[var(--primary-blue)]/30 transition focus:ring-4"
              autoComplete="username"
            />

            <label className="block text-sm font-medium text-[var(--navy-dark)]" htmlFor="password">
              Password
            </label>
            <input
              id="password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="mt-1 w-full rounded-xl border border-[var(--stroke)] px-4 py-2 text-sm outline-none ring-[var(--primary-blue)]/30 transition focus:ring-4"
              autoComplete="current-password"
            />

            {authError ? <p className="text-sm text-red-600">{authError}</p> : null}

            <button
              type="submit"
              className="w-full rounded-xl bg-[var(--secondary-purple)] px-4 py-3 text-sm font-semibold text-white transition hover:opacity-90"
            >
              Sign in
            </button>
          </form>
        </section>
      </main>
    );
  }

  return (
    <div>
      <div className="mx-auto flex max-w-[1500px] justify-end px-6 pt-6">
        {boardError ? <p className="mr-4 self-center text-sm text-red-600">{boardError}</p> : null}
        <button
          type="button"
          onClick={handleLogout}
          className="rounded-xl border border-[var(--stroke)] bg-white px-4 py-2 text-sm font-semibold text-[var(--navy-dark)] shadow-sm transition hover:bg-[var(--surface)]"
        >
          Log out
        </button>
      </div>
      {isBoardLoading || !board ? (
        <main className="mx-auto flex min-h-[50vh] max-w-3xl items-center justify-center px-6">
          <p className="text-sm font-medium text-[var(--gray-text)]">Loading board...</p>
        </main>
      ) : (
        <KanbanBoard
          board={board}
          onBoardChange={handleBoardChange}
          isSaving={isSaving}
          saveError={saveError}
          rightPanel={<AIChatSidebar onBoardUpdated={handleBoardUpdatedFromAI} />}
        />
      )}
    </div>
  );
}
