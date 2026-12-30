"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { errorMessage, fetchSession, logout, onSessionExpired, type User } from "@/lib/api";
import { navigate, useRoute } from "@/lib/useRoute";
import { AccountView } from "@/components/AccountView";
import { AppHeader } from "@/components/AppHeader";
import { AuthForm } from "@/components/AuthForm";
import { BoardsView } from "@/components/BoardsView";
import { BoardView, type SaveBoard } from "@/components/BoardView";
import { MyWorkView } from "@/components/MyWorkView";
import { LoadState } from "@/components/ui";
import { UsersView } from "@/components/UsersView";

export default function Home() {
  const [isLoading, setIsLoading] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [canRegister, setCanRegister] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const saveBoard = useRef<SaveBoard | null>(null);
  const route = useRoute();

  useEffect(() => {
    onSessionExpired(() => {
      setUser(null);
      setNotice("Your session has expired. Please sign in again.");
    });
    const loadSession = async () => {
      try {
        const session = await fetchSession();
        setUser(session.user);
        setCanRegister(session.can_register);
      } catch (error) {
        setNotice(errorMessage(error));
      } finally {
        setIsLoading(false);
      }
    };
    void loadSession();
    return () => onSessionExpired(null);
  }, []);

  const handleSaveReady = useCallback((save: SaveBoard | null) => {
    saveBoard.current = save;
  }, []);

  const handleLogout = async () => {
    setLogoutError(null);
    const isSaved = (await saveBoard.current?.()) ?? true;
    if (!isSaved && !window.confirm("Your latest changes are not saved. Log out anyway?")) {
      return;
    }
    try {
      await logout();
    } catch {
      setLogoutError("Unable to log out. Please try again.");
      return;
    }
    navigate("#/");
    setNotice(null);
    setUser(null);
  };

  if (isLoading) {
    return <LoadState error={null} onRetry={() => {}} />;
  }

  if (!user) {
    return (
      <AuthForm
        notice={notice}
        canRegister={canRegister}
        onSignedIn={(signedIn) => {
          setNotice(null);
          setLogoutError(null);
          setUser(signedIn);
        }}
      />
    );
  }

  return (
    <>
      <AppHeader user={user} route={route} error={logoutError} onLogout={handleLogout} />
      {route.view === "boards" ? <BoardsView /> : null}
      {route.view === "board" ? (
        <BoardView
          key={route.boardId}
          boardId={route.boardId}
          cardId={route.cardId}
          user={user}
          onSaveReady={handleSaveReady}
        />
      ) : null}
      {route.view === "my-work" ? <MyWorkView /> : null}
      {route.view === "account" ? <AccountView user={user} onUserChange={setUser} /> : null}
      {route.view === "users" ? <UsersView currentUser={user} /> : null}
    </>
  );
}
