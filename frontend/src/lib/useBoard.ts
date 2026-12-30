import { useCallback, useEffect, useRef, useState } from "react";
import {
  ApiError,
  errorMessage,
  fetchBoard,
  requestBoardChat,
  saveBoard,
  type BoardChatHistoryMessage,
} from "@/lib/api";
import type { BoardData } from "@/lib/kanban";
import { mergeBoards } from "@/lib/merge";

const REFRESH_MS = 15_000;
const MAX_CONFLICTS = 5;

/**
 * Owns one board and keeps it in sync with the server. Edits show immediately
 * and are saved one request at a time, always sending the newest board, so a
 * slow response can never overwrite a later edit. If someone else saved first,
 * the edits are merged into their version and saved again.
 */
export const useBoard = (boardId: number) => {
  const [board, setBoard] = useState<BoardData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isChatting, setIsChatting] = useState(false);

  // What the user sees, and the last version known to be on the server.
  const latest = useRef<BoardData | null>(null);
  const saved = useRef<BoardData | null>(null);
  const hasUnsavedEdits = useRef(false);
  const activeSave = useRef<Promise<boolean> | null>(null);

  const show = useCallback((next: BoardData) => {
    latest.current = next;
    setBoard(next);
  }, []);

  const showSaved = useCallback(
    (next: BoardData) => {
      saved.current = next;
      show(next);
    },
    [show]
  );

  /** Loads the board, discarding any unsaved edits. */
  const load = useCallback(async () => {
    try {
      const next = await fetchBoard(boardId);
      hasUnsavedEdits.current = false;
      setLoadError(null);
      showSaved(next);
    } catch (error) {
      setLoadError(errorMessage(error));
    }
  }, [boardId, showSaved]);

  const saveUntilClean = useCallback(async () => {
    setSaveError(null);
    setIsSaving(true);
    let conflicts = 0;
    try {
      while (hasUnsavedEdits.current && latest.current) {
        hasUnsavedEdits.current = false;
        const sent = latest.current;
        try {
          const { version } = await saveBoard(boardId, sent);
          saved.current = { ...sent, version };
          // Take only the version: the user may have edited during the request.
          latest.current = { ...latest.current, version };
        } catch (error) {
          const isConflict = error instanceof ApiError && error.status === 409;
          if (!isConflict || !saved.current || ++conflicts > MAX_CONFLICTS) {
            throw error;
          }
          const theirs = await fetchBoard(boardId);
          show(mergeBoards(saved.current, latest.current, theirs));
          saved.current = theirs;
          hasUnsavedEdits.current = true;
        }
      }
      return true;
    } catch (error) {
      hasUnsavedEdits.current = true;
      setSaveError(`Unable to save changes. ${errorMessage(error)}`);
      return false;
    } finally {
      setIsSaving(false);
    }
  }, [boardId, show]);

  /** Saves pending edits. Resolves to false if they could not be saved. */
  const save = useCallback(() => {
    activeSave.current ??= saveUntilClean().finally(() => {
      activeSave.current = null;
    });
    return activeSave.current;
  }, [saveUntilClean]);

  const change = useCallback(
    (next: BoardData) => {
      if (!latest.current) {
        return;
      }
      show({ ...next, version: latest.current.version });
      hasUnsavedEdits.current = true;
      void save();
    },
    [save, show]
  );

  /** Shows changes made by others, unless the user has edits of their own. */
  const refresh = useCallback(async () => {
    const isEditing = () => hasUnsavedEdits.current || activeSave.current !== null;
    if (isEditing()) {
      return;
    }
    const version = latest.current?.version;
    const next = await fetchBoard(boardId).catch(() => null);
    if (next && !isEditing() && latest.current?.version === version) {
      showSaved(next);
    }
  }, [boardId, showSaved]);

  const chat = useCallback(
    async (question: string, history: BoardChatHistoryMessage[]) => {
      setIsChatting(true);
      try {
        if (!(await save())) {
          throw new Error("Your latest changes could not be saved, so the message was not sent.");
        }
        const response = await requestBoardChat(boardId, question, history);
        showSaved(response.board);
        return response.assistant_message;
      } finally {
        setIsChatting(false);
      }
    },
    [boardId, save, showSaved]
  );

  useEffect(() => {
    const loadBoard = async () => {
      await load();
    };
    void loadBoard();
  }, [load]);

  useEffect(() => {
    const refreshIfVisible = () => {
      if (!document.hidden) {
        void refresh();
      }
    };
    const timer = window.setInterval(refreshIfVisible, REFRESH_MS);
    const warnIfUnsaved = (event: BeforeUnloadEvent) => {
      if (hasUnsavedEdits.current || activeSave.current) {
        event.preventDefault();
      }
    };
    window.addEventListener("focus", refreshIfVisible);
    window.addEventListener("beforeunload", warnIfUnsaved);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refreshIfVisible);
      window.removeEventListener("beforeunload", warnIfUnsaved);
    };
  }, [refresh]);

  return { board, loadError, saveError, isSaving, isChatting, load, change, save, refresh, chat };
};
