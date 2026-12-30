"use client";

import { useState, type FormEvent } from "react";
import { changePassword, updateDisplayName, type User } from "@/lib/api";
import { useAction } from "@/lib/useAction";
import { Button, ErrorText, Field, inputClass, Page, Panel } from "@/components/ui";

type AccountViewProps = { user: User; onUserChange: (user: User) => void };

const ProfileForm = ({ user, onUserChange }: AccountViewProps) => {
  const [displayName, setDisplayName] = useState(user.display_name);
  const { isBusy, error, run } = useAction();

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => onUserChange(await updateDisplayName(displayName)));
  };

  return (
    <Panel title="Profile">
      <form onSubmit={handleSubmit} className="max-w-sm space-y-4">
        <p className="text-sm text-[var(--gray-text)]">Signed in as {user.username}</p>
        <Field label="Display name">
          <input
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
            className={inputClass}
            maxLength={60}
            required
          />
        </Field>
        <ErrorText>{error}</ErrorText>
        <Button type="submit" variant="primary" disabled={isBusy}>
          Save name
        </Button>
      </form>
    </Panel>
  );
};

const PasswordForm = () => {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [isDone, setIsDone] = useState(false);
  const { isBusy, error, run } = useAction();

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setIsDone(false);
    if (await run(() => changePassword(current, next))) {
      setCurrent("");
      setNext("");
      setIsDone(true);
    }
  };

  return (
    <Panel title="Password">
      <form onSubmit={handleSubmit} className="max-w-sm space-y-4">
        <Field label="Current password">
          <input
            type="password"
            value={current}
            onChange={(event) => setCurrent(event.target.value)}
            className={inputClass}
            autoComplete="current-password"
            maxLength={128}
            required
          />
        </Field>
        <Field label="New password (at least 8 characters)">
          <input
            type="password"
            value={next}
            onChange={(event) => setNext(event.target.value)}
            className={inputClass}
            autoComplete="new-password"
            minLength={8}
            maxLength={128}
            required
          />
        </Field>
        <ErrorText>{error}</ErrorText>
        {isDone ? (
          <p role="status" className="text-sm">
            Password changed. Other devices have been signed out.
          </p>
        ) : null}
        <Button type="submit" variant="primary" disabled={isBusy}>
          Change password
        </Button>
      </form>
    </Panel>
  );
};

export const AccountView = (props: AccountViewProps) => (
  <Page title="Account">
    <ProfileForm {...props} />
    <PasswordForm />
  </Page>
);
