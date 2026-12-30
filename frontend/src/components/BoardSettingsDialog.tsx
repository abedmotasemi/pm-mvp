"use client";

import { useState, type FormEvent } from "react";
import { copyBoard, deleteBoard, removeMember, setMember, transferOwnership, updateBoardSettings } from "@/lib/api";
import type { BoardData, Role } from "@/lib/kanban";
import { useAction } from "@/lib/useAction";
import { boardHref, navigate } from "@/lib/useRoute";
import { Button, ErrorText, Field, inputClass, Modal } from "@/components/ui";

type BoardSettingsDialogProps = {
  board: BoardData;
  username: string;
  /** Reloads the board after a change made here. */
  onChanged: () => Promise<void>;
  onClose: () => void;
};

const RoleOptions = () => (
  <>
    <option value="editor">Editor</option>
    <option value="viewer">Viewer</option>
  </>
);

export const BoardSettingsDialog = ({
  board,
  username,
  onChanged,
  onClose,
}: BoardSettingsDialogProps) => {
  const [name, setName] = useState(board.name);
  const [description, setDescription] = useState(board.description);
  const [newMember, setNewMember] = useState("");
  const [newRole, setNewRole] = useState<Role>("editor");
  const { isBusy, error, run } = useAction();
  const isOwner = board.role === "owner";

  const apply = async (action: () => Promise<unknown>) => {
    const succeeded = await run(action);
    if (succeeded) {
      await onChanged();
    }
    return succeeded;
  };

  const leaveView = async (action: () => Promise<unknown>) => {
    if (await run(action)) {
      navigate("#/");
    }
  };

  const handleDetails = async (event: FormEvent) => {
    event.preventDefault();
    if (await apply(() => updateBoardSettings(board.id, { name, description }))) {
      onClose();
    }
  };

  const handleAddMember = async (event: FormEvent) => {
    event.preventDefault();
    if (await apply(() => setMember(board.id, newMember.trim(), newRole))) {
      setNewMember("");
    }
  };

  const handleDelete = () => {
    if (window.confirm(`Delete "${board.name}" and all its cards? This cannot be undone.`)) {
      void leaveView(() => deleteBoard(board.id));
    }
  };

  const handleTransfer = (member: string) => {
    if (window.confirm(`Make ${member} the owner of "${board.name}"? You will become an editor.`)) {
      void apply(() => transferOwnership(board.id, member));
    }
  };

  const handleLeave = () => {
    if (window.confirm(`Leave "${board.name}"? Your cards on it will be unassigned.`)) {
      void leaveView(() => removeMember(board.id, username));
    }
  };

  return (
    <Modal title={isOwner ? "Board settings" : "Board members"} onClose={onClose}>
      <div className="space-y-6">
        <ErrorText>{error}</ErrorText>
        {isOwner ? (
          <form onSubmit={handleDetails} className="space-y-4">
            <Field label="Name">
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                className={inputClass}
                maxLength={100}
                required
              />
            </Field>
            <Field label="Description">
              <textarea
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                className={inputClass}
                maxLength={500}
                rows={2}
              />
            </Field>
            <Button type="submit" variant="primary" disabled={isBusy}>
              Save details
            </Button>
          </form>
        ) : null}

        <section aria-label="Members">
          <h3 className="mb-2 font-display text-base font-semibold">Members</h3>
          <ul className="divide-y divide-[var(--stroke)]">
            {board.members.map((member) => (
              <li key={member.username} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                <span className="min-w-0 flex-1 break-words">
                  {member.display_name}{" "}
                  <span className="text-[var(--gray-text)]">({member.username})</span>
                </span>
                {isOwner && member.role !== "owner" ? (
                  <>
                    <select
                      value={member.role}
                      disabled={isBusy}
                      onChange={(event) =>
                        void apply(() =>
                          setMember(board.id, member.username, event.target.value as Role)
                        )
                      }
                      aria-label={`Role of ${member.username}`}
                      className={`${inputClass} max-w-32`}
                    >
                      <RoleOptions />
                    </select>
                    <Button
                      disabled={isBusy}
                      onClick={() => handleTransfer(member.username)}
                      aria-label={`Make ${member.username} the owner`}
                    >
                      Make owner
                    </Button>
                    <Button
                      disabled={isBusy}
                      onClick={() => void apply(() => removeMember(board.id, member.username))}
                      aria-label={`Remove ${member.username}`}
                    >
                      Remove
                    </Button>
                  </>
                ) : (
                  <span className="text-[var(--gray-text)]">{member.role}</span>
                )}
              </li>
            ))}
          </ul>
          {isOwner ? (
            <form onSubmit={handleAddMember} className="mt-3 flex flex-wrap items-end gap-2">
              <Field label="Add a member by username">
                <input
                  value={newMember}
                  onChange={(event) => setNewMember(event.target.value)}
                  className={inputClass}
                  autoComplete="off"
                  required
                />
              </Field>
              <select
                value={newRole}
                onChange={(event) => setNewRole(event.target.value as Role)}
                aria-label="Role of the new member"
                className={`${inputClass} max-w-32`}
              >
                <RoleOptions />
              </select>
              <Button type="submit" disabled={isBusy}>
                Add member
              </Button>
            </form>
          ) : null}
        </section>

        <div className="flex flex-wrap gap-2 border-t border-[var(--stroke)] pt-5">
          <Button
            disabled={isBusy}
            onClick={() =>
              void run(async () => navigate(boardHref((await copyBoard(board.id)).id)))
            }
          >
            Copy board
          </Button>
          {isOwner ? (
            <>
              <Button
                disabled={isBusy}
                onClick={() =>
                  void apply(() =>
                    updateBoardSettings(board.id, { is_archived: !board.is_archived })
                  )
                }
              >
                {board.is_archived ? "Restore board" : "Archive board"}
              </Button>
              <Button variant="danger" disabled={isBusy} onClick={handleDelete}>
                Delete board
              </Button>
            </>
          ) : (
            <Button variant="danger" disabled={isBusy} onClick={handleLeave}>
              Leave board
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
};
