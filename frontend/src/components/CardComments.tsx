"use client";

import { useCallback, useState, type FormEvent } from "react";
import { addComment, deleteComment, fetchComments } from "@/lib/api";
import { useAction } from "@/lib/useAction";
import { useRemote } from "@/lib/useRemote";
import { Button, ErrorText, inputClass } from "@/components/ui";

type CardCommentsProps = {
  boardId: number;
  cardId: string;
  username: string;
  isOwner: boolean;
  isReadOnly: boolean;
};

export const CardComments = ({
  boardId,
  cardId,
  username,
  isOwner,
  isReadOnly,
}: CardCommentsProps) => {
  const {
    data: comments,
    error: loadError,
    reload,
  } = useRemote(useCallback(() => fetchComments(boardId, cardId), [boardId, cardId]));
  const [body, setBody] = useState("");
  const { isBusy, error, run } = useAction();

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (body.trim() && (await run(() => addComment(boardId, cardId, body)))) {
      setBody("");
      await reload();
    }
  };

  const handleDelete = async (commentId: number) => {
    if (await run(() => deleteComment(boardId, commentId))) {
      await reload();
    }
  };

  return (
    <section aria-label="Comments" className="mt-6 border-t border-[var(--stroke)] pt-5">
      <h3 className="mb-3 font-display text-base font-semibold">Comments</h3>
      {comments?.length === 0 ? (
        <p className="text-sm text-[var(--gray-text)]">No comments yet.</p>
      ) : null}
      <ul className="space-y-3">
        {comments?.map((comment) => (
          <li key={comment.id} className="rounded-2xl bg-[var(--surface)] px-4 py-3 text-sm">
            <div className="flex justify-between gap-2 text-xs text-[var(--gray-text)]">
              <span>
                <strong className="text-[var(--navy-dark)]">{comment.author}</strong>{" "}
                {new Date(comment.created_at).toLocaleString()}
              </span>
              {!isReadOnly && (isOwner || comment.username === username) ? (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleDelete(comment.id)}
                  className="font-semibold hover:text-red-600"
                >
                  Delete
                </button>
              ) : null}
            </div>
            <p className="mt-1 whitespace-pre-wrap break-words">{comment.body}</p>
          </li>
        ))}
      </ul>
      <ErrorText>{error ?? loadError}</ErrorText>
      {isReadOnly ? null : (
        <form onSubmit={handleSubmit} className="mt-3 space-y-2">
          <textarea
            value={body}
            onChange={(event) => setBody(event.target.value)}
            aria-label="New comment"
            placeholder="Write a comment"
            maxLength={2000}
            rows={2}
            className={inputClass}
          />
          <Button type="submit" disabled={isBusy}>
            Comment
          </Button>
        </form>
      )}
    </section>
  );
};
