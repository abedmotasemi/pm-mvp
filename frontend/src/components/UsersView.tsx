"use client";

import { useState, type FormEvent } from "react";
import { createUser, fetchUsers, updateUser, type User } from "@/lib/api";
import { useAction } from "@/lib/useAction";
import { useRemote } from "@/lib/useRemote";
import { Button, ErrorText, Field, inputClass, LoadState, Page, Panel } from "@/components/ui";

const EMPTY = { username: "", password: "", display_name: "", is_admin: false };

const NewUserForm = ({ onCreated }: { onCreated: () => Promise<void> }) => {
  const [form, setForm] = useState(EMPTY);
  const { isBusy, error, run } = useAction();

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (await run(() => createUser(form))) {
      setForm(EMPTY);
      await onCreated();
    }
  };

  return (
    <Panel title="Add a user">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Username">
            <input
              value={form.username}
              onChange={(event) => setForm({ ...form, username: event.target.value })}
              className={inputClass}
              autoComplete="off"
              minLength={3}
              maxLength={30}
              required
            />
          </Field>
          <Field label="Display name">
            <input
              value={form.display_name}
              onChange={(event) => setForm({ ...form, display_name: event.target.value })}
              className={inputClass}
              autoComplete="off"
              maxLength={60}
            />
          </Field>
          <Field label="Initial password">
            <input
              type="password"
              value={form.password}
              onChange={(event) => setForm({ ...form, password: event.target.value })}
              className={inputClass}
              autoComplete="new-password"
              minLength={8}
              maxLength={128}
              required
            />
          </Field>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={form.is_admin}
            onChange={(event) => setForm({ ...form, is_admin: event.target.checked })}
          />
          Administrator
        </label>
        <ErrorText>{error}</ErrorText>
        <Button type="submit" variant="primary" disabled={isBusy}>
          Add user
        </Button>
      </form>
    </Panel>
  );
};

type UserRowProps = { user: User; isSelf: boolean; onChanged: () => Promise<void> };

const UserRow = ({ user, isSelf, onChanged }: UserRowProps) => {
  const [password, setPassword] = useState<string | null>(null);
  const { isBusy, error, run } = useAction();

  const update = async (changes: Parameters<typeof updateUser>[1]) => {
    if (await run(() => updateUser(user.username, changes))) {
      setPassword(null);
      await onChanged();
    }
  };

  return (
    <li className="space-y-3 py-3" aria-label={user.username}>
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-full flex-1 break-words sm:min-w-0">
          <p className="font-semibold">{user.display_name}</p>
          <p className="text-xs text-[var(--gray-text)]">
            {user.username}
            {user.is_admin ? " · administrator" : ""}
            {user.is_active ? "" : " · deactivated"}
          </p>
        </div>
        {isSelf ? (
          <span className="text-xs text-[var(--gray-text)]">You</span>
        ) : (
          <>
            <Button disabled={isBusy} onClick={() => void update({ is_admin: !user.is_admin })}>
              {user.is_admin ? "Remove admin" : "Make admin"}
            </Button>
            <Button disabled={isBusy} onClick={() => setPassword("")}>
              Reset password
            </Button>
            <Button
              variant={user.is_active ? "danger" : "secondary"}
              disabled={isBusy}
              onClick={() => void update({ is_active: !user.is_active })}
            >
              {user.is_active ? "Deactivate" : "Reactivate"}
            </Button>
          </>
        )}
      </div>
      {password !== null ? (
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void update({ password });
          }}
        >
          <Field label={`New password for ${user.username}`}>
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className={inputClass}
              autoComplete="new-password"
              minLength={8}
              maxLength={128}
              required
              autoFocus
            />
          </Field>
          <Button type="submit" variant="primary" disabled={isBusy}>
            Set password
          </Button>
          <Button onClick={() => setPassword(null)}>Cancel</Button>
        </form>
      ) : null}
      <ErrorText>{error}</ErrorText>
    </li>
  );
};

export const UsersView = ({ currentUser }: { currentUser: User }) => {
  const { data: users, error, reload } = useRemote(fetchUsers);

  if (!users) {
    return <LoadState error={error} onRetry={() => void reload()} />;
  }

  return (
    <Page title="Users">
      <NewUserForm onCreated={reload} />
      <Panel title={`All users (${users.length})`}>
        <ErrorText>{error}</ErrorText>
        <ul className="divide-y divide-[var(--stroke)]">
          {users.map((user) => (
            <UserRow
              key={user.id}
              user={user}
              isSelf={user.id === currentUser.id}
              onChanged={reload}
            />
          ))}
        </ul>
      </Panel>
    </Page>
  );
};
