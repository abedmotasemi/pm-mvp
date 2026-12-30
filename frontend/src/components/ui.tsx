"use client";

import clsx from "clsx";
import { useEffect, useId, useRef, type ComponentProps, type ReactNode } from "react";

const buttonStyles = {
  primary: "bg-[var(--secondary-purple)] text-white hover:opacity-90",
  secondary:
    "border border-[var(--stroke)] bg-white text-[var(--navy-dark)] hover:bg-[var(--surface)]",
  danger: "border border-red-200 bg-white text-red-600 hover:bg-red-50",
};

type ButtonProps = ComponentProps<"button"> & { variant?: keyof typeof buttonStyles };

export const Button = ({
  variant = "secondary",
  type = "button",
  className,
  ...props
}: ButtonProps) => (
  <button
    type={type}
    className={clsx(
      "rounded-xl px-4 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-60",
      buttonStyles[variant],
      className
    )}
    {...props}
  />
);

export const inputClass =
  "w-full rounded-xl border border-[var(--stroke)] bg-white px-3 py-2 text-sm text-[var(--navy-dark)] outline-none ring-[var(--primary-blue)]/30 transition focus:border-[var(--primary-blue)] focus:ring-4 disabled:bg-[var(--surface)]";

export const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  <label className="block text-sm font-medium text-[var(--navy-dark)]">
    <span className="mb-1 block">{label}</span>
    {children}
  </label>
);

export const ErrorText = ({ children }: { children: ReactNode }) =>
  children ? (
    <p role="alert" className="text-sm text-red-600">
      {children}
    </p>
  ) : null;

export const Panel = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="rounded-3xl border border-[var(--stroke)] bg-white p-6 shadow-[var(--shadow)]">
    <h2 className="mb-4 font-display text-lg font-semibold">{title}</h2>
    {children}
  </section>
);

export const Page = ({ title, children }: { title: string; children: ReactNode }) => (
  <main className="mx-auto max-w-5xl space-y-6 px-6 py-10">
    <h1 className="font-display text-3xl font-semibold">{title}</h1>
    {children}
  </main>
);

/** Shown until data has loaded: the error with a retry button, or a loading message. */
export const LoadState = ({ error, onRetry }: { error: string | null; onRetry: () => void }) =>
  error ? (
    <div role="alert" className="space-y-3 py-10 text-center">
      <p className="text-sm text-red-600">{error}</p>
      <Button onClick={onRetry}>Try again</Button>
    </div>
  ) : (
    <p className="py-10 text-center text-sm font-medium text-[var(--gray-text)]">Loading...</p>
  );

type ModalProps = { title: string; onClose: () => void; children: ReactNode };

export const Modal = ({ title, onClose, children }: ModalProps) => {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      // Browsers do not always let onCancel stop Escape from closing a dialog,
      // so Escape is handled first, and a dialog closed anyway is shown again
      // until the parent decides to remove it.
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          onClose();
        }
      }}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClose={() => {
        if (ref.current && !ref.current.open) {
          ref.current.showModal();
          onClose();
        }
      }}
      className="m-auto max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white p-6 text-[var(--navy-dark)] shadow-[var(--shadow)] backdrop:bg-[var(--navy-dark)]/40"
    >
      <div className="mb-5 flex items-start justify-between gap-4">
        <h2 id={titleId} className="min-w-0 break-words font-display text-xl font-semibold">
          {title}
        </h2>
        <Button onClick={onClose}>Close</Button>
      </div>
      {children}
    </dialog>
  );
};
