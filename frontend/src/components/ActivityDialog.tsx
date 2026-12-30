"use client";

import { useCallback } from "react";
import { fetchActivity } from "@/lib/api";
import { useRemote } from "@/lib/useRemote";
import { LoadState, Modal } from "@/components/ui";

type ActivityDialogProps = { boardId: number; onClose: () => void };

export const ActivityDialog = ({ boardId, onClose }: ActivityDialogProps) => {
  const {
    data: entries,
    error,
    reload,
  } = useRemote(useCallback(() => fetchActivity(boardId), [boardId]));

  return (
    <Modal title="Activity" onClose={onClose}>
      {!entries ? (
        <LoadState error={error} onRetry={() => void reload()} />
      ) : entries.length === 0 ? (
        <p className="text-sm text-[var(--gray-text)]">Nothing has happened yet.</p>
      ) : (
        <ul className="space-y-3 text-sm">
          {entries.map((entry) => (
            <li key={entry.id} className="break-words">
              <strong>{entry.author}</strong> {entry.message}
              <span className="block text-xs text-[var(--gray-text)]">
                {new Date(entry.created_at).toLocaleString()}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
};
