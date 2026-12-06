import { Brand } from "@/components/brand";
import { AppNav, type NavItem } from "@/components/app-nav";
import { SignOutButton } from "@/components/sign-out-button";

type Props = {
  nav: NavItem[];
  user: { name: string; detail: string };
  children: React.ReactNode;
};

const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");

/**
 * Staff frame (D-055, direction A): white sidebar with icon navigation on large screens,
 * a top bar with a scrolling nav row below that. Content sits on the grey canvas.
 */
export function StaffShell({ nav, user, children }: Props) {
  return (
    <div data-panel="staff" className="flex flex-1 flex-col bg-background lg:flex-row">
      <aside className="border-b bg-white lg:sticky lg:top-0 lg:flex lg:h-svh lg:w-60 lg:shrink-0 lg:flex-col lg:border-r lg:border-b-0">
        <div className="flex items-center justify-between gap-3 px-4 py-3 lg:px-5 lg:py-5">
          <Brand />
          <div className="lg:hidden"><SignOutButton tone="light" /></div>
        </div>
        <div className="px-3 pb-2 lg:flex-1 lg:pb-0">
          <AppNav items={nav} variant="sidebar" />
        </div>
        <div className="hidden items-center gap-3 border-t px-4 py-4 lg:flex">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-ink text-xs font-bold text-white" aria-hidden>{initials(user.name)}</span>
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate text-sm font-semibold">{user.name}</p>
            <p className="truncate text-xs text-muted-foreground">{user.detail}</p>
          </div>
        </div>
        <div className="hidden px-4 pb-4 lg:block"><SignOutButton tone="light" full /></div>
      </aside>
      <main className="min-w-0 flex-1 px-4 py-6 sm:px-8 lg:py-8">
        <div className="mx-auto max-w-7xl">{children}</div>
      </main>
    </div>
  );
}

/**
 * Student frame (D-055, direction B): indigo top bar with pill navigation, Plus Jakarta Sans,
 * on a lavender-white canvas. `data-panel="student"` re-maps the theme for everything inside.
 */
export function StudentShell({ nav, user, children }: Props) {
  return (
    <div data-panel="student" className="flex flex-1 flex-col bg-background">
      <header className="bg-portal text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-8 gap-y-2 px-4 py-3 sm:px-8">
          <Brand tone="light" variant="portal" label="Student portal" />
          <div className="order-last w-full sm:order-none sm:w-auto"><AppNav items={nav} variant="pill" /></div>
          <div className="ml-auto flex items-center gap-3">
            <div className="hidden text-right leading-tight sm:block">
              <p className="text-sm font-bold">{user.name}</p>
              <p className="text-xs text-portal-soft tabular-nums">{user.detail}</p>
            </div>
            <SignOutButton tone="dark" />
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-8">{children}</main>
    </div>
  );
}
