"use client";

import { useState, type FormEvent } from "react";
import { createId, PRIORITIES, type Card, type Member, type Priority } from "@/lib/kanban";
import { Button, Field, inputClass, Modal } from "@/components/ui";
import { CardComments } from "@/components/CardComments";

type CardDialogProps = {
  boardId: number;
  card: Card;
  members: Member[];
  username: string;
  isOwner: boolean;
  isReadOnly: boolean;
  /** Receives only the fields the user changed, so that nobody else's changes are undone. */
  onSave: (changes: Partial<Card>) => void;
  onClose: () => void;
};

const parseLabels = (text: string) => [
  ...new Set(
    text
      .split(",")
      .map((label) => label.trim().slice(0, 30))
      .filter(Boolean)
  ),
].slice(0, 10);

export const CardDialog = ({
  boardId,
  card,
  members,
  username,
  isOwner,
  isReadOnly,
  onSave,
  onClose,
}: CardDialogProps) => {
  const [original] = useState(card);
  const [draft, setDraft] = useState(card);
  const [labels, setLabels] = useState(card.labels.join(", "));
  const [newStep, setNewStep] = useState("");

  const set = (changes: Partial<Card>) => setDraft({ ...draft, ...changes });

  const withNewStep = () => {
    const text = newStep.trim();
    return text && draft.checklist.length < 50
      ? [...draft.checklist, { id: createId("step"), text, done: false }]
      : draft.checklist;
  };

  const addStep = () => {
    set({ checklist: withNewStep() });
    setNewStep("");
  };

  /** The fields the user changed. */
  const getChanges = (): Partial<Card> => {
    const edited: Card = {
      ...draft,
      title: draft.title.trim(),
      details: draft.details.trim(),
      labels: parseLabels(labels),
      checklist: withNewStep(),
    };
    return Object.fromEntries(
      Object.entries(edited).filter(
        ([field, value]) =>
          JSON.stringify(value) !== JSON.stringify(original[field as keyof Card])
      )
    );
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!draft.title.trim()) {
      return;
    }
    const changes = getChanges();
    if (Object.keys(changes).length > 0) {
      onSave(changes);
    }
    onClose();
  };

  const handleClose = () => {
    const isEdited = !isReadOnly && Object.keys(getChanges()).length > 0;
    if (!isEdited || window.confirm("Discard your changes to this card?")) {
      onClose();
    }
  };

  return (
    <Modal title={card.title} onClose={handleClose}>
      <form onSubmit={handleSubmit}>
        <fieldset disabled={isReadOnly} className="space-y-4">
          <Field label="Title">
            <input
              value={draft.title}
              onChange={(event) => set({ title: event.target.value })}
              className={inputClass}
              maxLength={200}
              required
            />
          </Field>
          <Field label="Details">
            <textarea
              value={draft.details}
              onChange={(event) => set({ details: event.target.value })}
              className={inputClass}
              maxLength={5000}
              rows={4}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Assignee">
              <select
                value={draft.assignee ?? ""}
                onChange={(event) => set({ assignee: event.target.value || null })}
                className={inputClass}
              >
                <option value="">Nobody</option>
                {members.map((member) => (
                  <option key={member.username} value={member.username}>
                    {member.display_name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Priority">
              <select
                value={draft.priority}
                onChange={(event) => set({ priority: event.target.value as Priority })}
                className={inputClass}
              >
                {PRIORITIES.map((priority) => (
                  <option key={priority} value={priority}>
                    {priority}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Due date">
              <input
                type="date"
                value={draft.due_date ?? ""}
                onChange={(event) => set({ due_date: event.target.value || null })}
                className={inputClass}
                max="9999-12-31"
              />
            </Field>
          </div>
          <Field label="Labels (separated by commas)">
            <input
              value={labels}
              onChange={(event) => setLabels(event.target.value)}
              className={inputClass}
            />
          </Field>

          <div>
            <h3 className="mb-2 text-sm font-medium">Checklist</h3>
            <ul className="space-y-1">
              {draft.checklist.map((item) => (
                <li key={item.id} className="flex items-center gap-2 text-sm">
                  <label className="flex min-w-0 flex-1 items-center gap-2 break-words">
                    <input
                      type="checkbox"
                      checked={item.done}
                      onChange={(event) =>
                        set({
                          checklist: draft.checklist.map((other) =>
                            other.id === item.id ? { ...other, done: event.target.checked } : other
                          ),
                        })
                      }
                    />
                    <span className={item.done ? "line-through" : undefined}>{item.text}</span>
                  </label>
                  {isReadOnly ? null : (
                    <button
                      type="button"
                      aria-label={`Delete step ${item.text}`}
                      onClick={() =>
                        set({ checklist: draft.checklist.filter((other) => other.id !== item.id) })
                      }
                      className="text-xs font-semibold text-[var(--gray-text)] hover:text-red-600"
                    >
                      Remove
                    </button>
                  )}
                </li>
              ))}
            </ul>
            {isReadOnly ? null : (
              <div className="mt-2 flex gap-2">
                <input
                  value={newStep}
                  onChange={(event) => setNewStep(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      addStep();
                    }
                  }}
                  aria-label="New step"
                  placeholder="Add a step"
                  maxLength={200}
                  className={inputClass}
                />
                <Button onClick={addStep}>Add</Button>
              </div>
            )}
          </div>
          {isReadOnly ? null : (
            <Button type="submit" variant="primary">
              Save
            </Button>
          )}
        </fieldset>
      </form>
      <CardComments
        boardId={boardId}
        cardId={card.id}
        username={username}
        isOwner={isOwner}
        isReadOnly={isReadOnly}
      />
    </Modal>
  );
};
