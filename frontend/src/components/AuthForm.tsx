"use client";

import { useState, type FormEvent } from "react";
import { ApiError, login, register, type User } from "@/lib/api";
import { useAction } from "@/lib/useAction";
import { Button, ErrorText, Field, inputClass } from "@/components/ui";

type AuthFormProps = {
  notice: string | null;
  canRegister: boolean;
  onSignedIn: (user: User) => void;
};

export const AuthForm = ({ notice, canRegister, onSignedIn }: AuthFormProps) => {
  const [isNew, setIsNew] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const { isBusy, error, run } = useAction();

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      const { user } = isNew
        ? await register(username, password, displayName)
        : await login(username, password);
      if (!user) {
        throw new ApiError("Unable to sign in. Please try again.", 500);
      }
      onSignedIn(user);
    });
  };

  return (
    <main className="mx-auto flex min-h-screen max-w-md items-center px-6">
      <section className="w-full rounded-3xl border border-[var(--stroke)] bg-white p-8 shadow-[var(--shadow)]">
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-[var(--gray-text)]">
          Kanban Studio
        </p>
        <h1 className="mt-3 font-display text-3xl font-semibold">
          {isNew ? "Create account" : "Sign in"}
        </h1>

        <form className="mt-6 space-y-4" onSubmit={handleSubmit}>
          <Field label="Username">
            <input
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              className={inputClass}
              autoComplete="username"
              required
              {...(isNew && {
                minLength: 3,
                maxLength: 30,
                pattern: "[A-Za-z0-9._\\-]+",
                title: "Letters, numbers, dots, dashes and underscores",
              })}
            />
          </Field>
          {isNew ? (
            <Field label="Display name (optional)">
              <input
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                className={inputClass}
                autoComplete="name"
                maxLength={60}
              />
            </Field>
          ) : null}
          <Field label={isNew ? "Password (at least 8 characters)" : "Password"}>
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className={inputClass}
              autoComplete={isNew ? "new-password" : "current-password"}
              minLength={isNew ? 8 : undefined}
              maxLength={128}
              required
            />
          </Field>
          <ErrorText>{error ?? notice}</ErrorText>
          <Button type="submit" variant="primary" disabled={isBusy} className="w-full py-3">
            {isNew ? "Create account" : "Sign in"}
          </Button>
        </form>

        {canRegister ? (
          <button
            type="button"
            onClick={() => setIsNew(!isNew)}
            className="mt-4 text-sm font-semibold text-[var(--primary-blue)] hover:underline"
          >
            {isNew ? "I already have an account" : "Create a new account"}
          </button>
        ) : (
          <p className="mt-4 text-sm text-[var(--gray-text)]">
            Ask an administrator if you need an account.
          </p>
        )}
      </section>
    </main>
  );
};
