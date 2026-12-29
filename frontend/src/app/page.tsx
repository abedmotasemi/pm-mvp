"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { AIChat } from "@/components/AIChat";
import { KanbanBoard } from "@/components/KanbanBoard";
import { ApiError, fetchSession, loginRequest, logoutRequest } from "@/lib/api";
import { useBoard } from "@/lib/useBoard";

export default function Home() {
  const [isLoading, setIsLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [logoutError, setLogoutError] = useState<string | null>(null);

  const handleSessionExpired = useCallback(() => {
    setIsAuthenticated(false);
    setAuthError("Your session has expired. Please sign in again.");
  }, []);

  const {
    board,
    loadError,
    saveError,
    isSaving,
    isChatting,
    load,
    change,
    save,
    chat,
    clear,
  } = useBoard(handleSessionExpired);

  useEffect(() => {
    const loadSession = async () => {
      try {
        const { authenticated } = await fetchSession();
        setIsAuthenticated(authenticated);
        if (authenticated) {
          void load();
        }
      } catch {
        setAuthError("Unable to reach the server. Please try again.");
      } finally {
        setIsLoading(false);
      }
    };

    void loadSession();
  }, [load]);

  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAuthError(null);

    try {
      await loginRequest(username, password);
    } catch (error) {
      setAuthError(
        error instanceof ApiError && error.status === 401
          ? "Invalid credentials. Use user / password."
          : "Unable to sign in right now. Please try again."
      );
      return;
    }

    clear();
    setIsAuthenticated(true);
    setUsername("");
    setPassword("");
    void load();
  };

  const handleLogout = async () => {
    setLogoutError(null);
    await save();
    try {
      await logoutRequest();
    } catch {
      setLogoutError("Unable to log out. Please try again.");
      return;
    }
    clear();
    setAuthError(null);
    setIsAuthenticated(false);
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

            {authError ? (
              <p role="alert" className="text-sm text-red-600">
                {authError}
              </p>
            ) : null}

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
        {logoutError ? (
          <p role="alert" className="mr-4 self-center text-sm text-red-600">
            {logoutError}
          </p>
        ) : null}
        <button
          type="button"
          onClick={handleLogout}
          className="rounded-xl border border-[var(--stroke)] bg-white px-4 py-2 text-sm font-semibold text-[var(--navy-dark)] shadow-sm transition hover:bg-[var(--surface)]"
        >
          Log out
        </button>
      </div>
      {!board ? (
        <main className="mx-auto flex min-h-[50vh] max-w-3xl items-center justify-center px-6">
          {loadError ? (
            <div role="alert" className="text-center">
              <p className="text-sm text-red-600">{loadError}</p>
              <button
                type="button"
                onClick={() => void load()}
                className="mt-3 rounded-xl border border-[var(--stroke)] bg-white px-4 py-2 text-sm font-semibold text-[var(--navy-dark)]"
              >
                Try again
              </button>
            </div>
          ) : (
            <p className="text-sm font-medium text-[var(--gray-text)]">Loading board...</p>
          )}
        </main>
      ) : (
        <KanbanBoard
          board={board}
          onBoardChange={change}
          onRetrySave={() => void save()}
          isLocked={isChatting}
          isSaving={isSaving}
          saveError={saveError}
          topPanel={<AIChat onSend={chat} />}
        />
      )}
    </div>
  );
}
