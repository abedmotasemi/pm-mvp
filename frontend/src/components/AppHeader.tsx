import clsx from "clsx";
import type { User } from "@/lib/api";
import type { Route } from "@/lib/useRoute";
import { Button, ErrorText } from "@/components/ui";

type AppHeaderProps = {
  user: User;
  route: Route;
  error: string | null;
  onLogout: () => void;
};

export const AppHeader = ({ user, route, error, onLogout }: AppHeaderProps) => {
  const links = [
    { href: "#/", label: "Boards", isCurrent: route.view === "boards" || route.view === "board" },
    { href: "#/my-work", label: "My work", isCurrent: route.view === "my-work" },
    ...(user.is_admin
      ? [{ href: "#/users", label: "Users", isCurrent: route.view === "users" }]
      : []),
    { href: "#/account", label: "Account", isCurrent: route.view === "account" },
  ];

  return (
    <header className="border-b border-[var(--stroke)] bg-white">
      <div className="mx-auto flex max-w-[1500px] flex-wrap items-center gap-x-6 gap-y-2 px-6 py-3">
        <p className="font-display text-lg font-semibold">
          <span className="mr-2 inline-block h-2 w-6 rounded-full bg-[var(--accent-yellow)]" />
          Kanban Studio
        </p>
        <nav aria-label="Main" className="flex flex-1 flex-wrap gap-1">
          {links.map((link) => (
            <a
              key={link.href}
              href={link.href}
              aria-current={link.isCurrent ? "page" : undefined}
              className={clsx(
                "rounded-xl px-3 py-2 text-sm font-semibold transition hover:bg-[var(--surface)]",
                link.isCurrent ? "text-[var(--primary-blue)]" : "text-[var(--navy-dark)]"
              )}
            >
              {link.label}
            </a>
          ))}
        </nav>
        <ErrorText>{error}</ErrorText>
        <Button onClick={onLogout}>Log out</Button>
      </div>
    </header>
  );
};
