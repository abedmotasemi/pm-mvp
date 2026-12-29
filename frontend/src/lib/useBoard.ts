import { useCallback, useRef, useState } from "react";
import {
  ApiError,
  fetchBoard,
  requestBoardChat,
  saveBoard,
  type BoardChatHistoryMessage,
} from "@/lib/api";
import type { BoardData } from "@/lib/kanban";

const isStatus = (error: unknown, status: number) =>
  error instanceof ApiError && error.status === status;

/**
 * Owns the board and keeps it in sync with the server. Edits show immediately
 * and are saved one request at a time, always sending the newest board, so a
 * slow response can never overwrite a later edit.
 */
export const useBoard = (onSignedOut: () => void) => {
  const [board, setBoard] = useState<BoardData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isChatting, setIsChatting] = useState(false);

  const latest = useRef<BoardData | null>(null);
  const hasUnsavedEdits = useRef(false);
  const activeSave = useRef<Promise<boolean> | null>(null);

  const show = useCallback((next: BoardData | null) => {
    latest.current = next;
    setBoard(next);
  }, []);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const next = await fetchBoard();
      hasUnsavedEdits.current = false;
      show(next);
    } catch (error) {
      if (isStatus(error, 401)) {
        onSignedOut();
      } else {
        setLoadError("Unable to load board data.");
      }
    }
  }, [onSignedOut, show]);

  const saveUntilClean = useCallback(async () => {
    setSaveError(null);
    setIsSaving(true);
    try {
      while (hasUnsavedEdits.current && latest.current) {
        hasUnsavedEdits.current = false;
        const { version } = await saveBoard(latest.current);
        // Take only the version: the user may have edited during the request.
        if (latest.current) {
          latest.current = { ...latest.current, version };
        }
      }
      return true;
    } catch (error) {
      if (isStatus(error, 401)) {
        onSignedOut();
      } else if (isStatus(error, 409)) {
        await load();
        setSaveError(
          "The board was changed in another window, so your last edit was not saved. Showing the latest version."
        );
      } else {
        hasUnsavedEdits.current = true;
        setSaveError("Unable to save changes right now.");
      }
      return false;
    } finally {
      setIsSaving(false);
    }
  }, [load, onSignedOut]);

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

  const chat = useCallback(
    async (question: string, history: BoardChatHistoryMessage[]) => {
      setIsChatting(true);
      try {
        if (!(await save())) {
          throw new Error("Your latest changes could not be saved, so the message was not sent.");
        }
        const response = await requestBoardChat(question, history);
        show(response.board);
        return response.assistant_message;
      } catch (error) {
        if (isStatus(error, 401)) {
          onSignedOut();
        }
        throw error;
      } finally {
        setIsChatting(false);
      }
    },
    [onSignedOut, save, show]
  );

  const clear = useCallback(() => {
    hasUnsavedEdits.current = false;
    setLoadError(null);
    setSaveError(null);
    show(null);
  }, [show]);

  return {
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
  };
};
