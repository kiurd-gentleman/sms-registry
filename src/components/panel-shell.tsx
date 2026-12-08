import Link from "next/link";
import { PendingNavProvider } from "@/components/pending-nav";
import { SidebarScroll } from "@/components/sidebar-scroll";
import { Sparkles } from "lucide-react";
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
 * Staff frame (D-103, refines D-055): dark navy sidebar with icon navigation and counts on large screens,
 * an AI assistant card when suggestions wait, and the signed-in user at the foot. Below `lg` the sidebar
 * becomes a navy top bar with a scrolling nav row. Content sits on the grey canvas.
 */
export function StaffShell({ nav, aiNav = [], user, aiWaiting = 0, children }: Props & { aiNav?: NavItem[]; aiWaiting?: number }) {
  return (
    <div data-panel="staff" className="flex flex-1 flex-col bg-background lg:flex-row">
      <aside className="bg-navy text-white print:hidden lg:sticky lg:top-0 lg:flex lg:h-svh lg:w-64 lg:shrink-0 lg:flex-col">
        <div className="flex items-center justify-between gap-3 px-4 py-3 lg:px-5 lg:pt-6 lg:pb-5">
          <div className="leading-tight">
            <Brand tone="light" />
            <p className="mt-0.5 hidden pl-[42px] text-xs text-[#8a9bb5] lg:block">Staff panel</p>
          </div>
          <div className="flex items-center gap-2 lg:hidden">
            <Link href="/staff/profile" aria-label="My profile" className="flex size-9 items-center justify-center rounded-full bg-saffron text-xs font-extrabold text-[#2a1a00]">{initials(user.name)}</Link>
            <SignOutButton tone="navy" />
          </div>
        </div>
        <p className="mx-6 mb-2 hidden text-[11px] font-bold tracking-[0.08em] text-[#6b7c97] uppercase lg:block">Workspace</p>
        {/* D-150: min-h-0 lets this flex child shrink, so the menu scrolls inside the screen-tall sidebar.
            D-155: <SidebarScroll> + `.sidebar-scroll` (globals.css) = slim hover-only scrollbar + edge fades when items are hidden. */}
        <SidebarScroll className="px-3 pb-3 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain lg:pb-4">
          <AppNav items={nav} variant="sidebar" />
          {aiNav.length > 0 && (
            <div className="mt-2 lg:mt-6">
              {/* D-118: the assistant gets its own section under the workspace menu. */}
              <p className="mx-3 mb-2 hidden text-[11px] font-bold tracking-[0.08em] text-[#6b7c97] uppercase lg:block">Assistant</p>
              <AppNav items={aiNav} variant="sidebar" />
            </div>
          )}
          {aiWaiting > 0 && (
            <div className="mx-1 mt-5 hidden rounded-xl border border-sky/25 bg-[#16264a] p-4 lg:block">
              <p className="flex items-center gap-2 text-sm font-bold"><Sparkles className="size-4 text-sky" aria-hidden />AI assistant</p>
              <p className="mt-1.5 mb-3 text-xs leading-relaxed text-[#afc3ff]">
                {aiWaiting} {aiWaiting === 1 ? "suggestion waits" : "suggestions wait"} for your decision. Nothing changes unless you approve.
              </p>
              <Link href="/staff/ai/decisions" className="inline-flex h-8 items-center rounded-md bg-registry px-3 text-xs font-bold text-white transition-colors hover:bg-registry-deep">Review</Link>
            </div>
          )}
        </SidebarScroll>
        <div className="hidden items-center gap-2 border-t border-white/[0.08] px-3 py-3 lg:flex">
          {/* D-119: the user row opens My profile. */}
          <Link href="/staff/profile" title="My profile" className="group flex min-w-0 flex-1 items-center gap-3 rounded-lg px-2 py-1.5 transition-colors hover:bg-white/[0.06]">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-saffron text-xs font-extrabold text-[#2a1a00] ring-2 ring-transparent transition group-hover:ring-saffron/40" aria-hidden>{initials(user.name)}</span>
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block truncate text-sm font-semibold">{user.name}</span>
              <span className="block truncate text-xs text-[#8a9bb5] group-hover:text-mist">View profile</span>
            </span>
          </Link>
          <SignOutButton tone="navy" iconOnly />
        </div>
      </aside>
      <main className="min-w-0 flex-1 px-4 py-6 sm:px-8 lg:py-8 print:p-0">
        <div className="mx-auto max-w-7xl"><PendingNavProvider>{children}</PendingNavProvider></div>
      </main>
    </div>
  );
}

/**
 * Student frame (D-103, refines D-055): indigo top bar with pill navigation in a soft track, Plus Jakarta Sans,
 * on a lavender-white canvas. Pages may continue the indigo below the bar with `PortalHero`.
 * `data-panel="student"` re-maps the theme for everything inside.
 */
export function StudentShell({ nav, user, children }: Props) {
  return (
    <div data-panel="student" className="flex flex-1 flex-col overflow-x-clip bg-background">
      <header className="bg-portal text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 sm:px-8">
          <Brand tone="light" variant="portal" label="Student portal" />
          <div className="order-last w-full sm:order-none sm:w-auto"><AppNav items={nav} variant="pill" /></div>
          <div className="ml-auto flex items-center gap-3">
            {/* D-122: name + avatar open My profile. */}
            <Link href="/student/profile" title="My profile" className="group flex items-center gap-3 rounded-full py-1 pr-1 pl-3 transition-colors hover:bg-white/10">
              <span className="hidden text-right leading-tight sm:block">
                <span className="block text-sm font-bold">{user.name}</span>
                <span className="block text-xs text-portal-soft tabular-nums">{user.detail}</span>
              </span>
              <span className="flex size-9 items-center justify-center rounded-full bg-[#3a3380] text-xs font-extrabold ring-2 ring-transparent transition group-hover:ring-saffron/60" aria-hidden>{initials(user.name)}</span>
              <span className="sr-only">My profile</span>
            </Link>
            <SignOutButton tone="dark" />
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-8"><PendingNavProvider>{children}</PendingNavProvider></main>
    </div>
  );
}

/** Full-width indigo band that continues the portal bar (D-103). Breaks out of `main`'s padding and width. */
export function PortalHero({ children }: { children: React.ReactNode }) {
  return (
    <section className="-mt-8 mx-[calc(50%-50vw)] bg-portal pb-24 text-white">
      <div className="mx-auto max-w-7xl px-4 pt-8 sm:px-8">{children}</div>
    </section>
  );
}
