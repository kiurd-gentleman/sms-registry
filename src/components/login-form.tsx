"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import { Brand } from "@/components/brand";
import { HeroBackdrop } from "@/components/hero-backdrop";
import { SidebarScroll } from "@/components/sidebar-scroll";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Demo = { email: string; name: string; note: string; tag?: string };
export type DemoAccounts = { label: string; password: string; accounts: Demo[] }[];

/**
 * The single sign-in form (D-052): just email and password, no role switch. The server works out whether
 * the email is a staff account or a student and sends back where to go. Styled as direction A (D-055).
 */
export function LoginForm({ demo }: { demo: DemoAccounts | null }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setPending(true);
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const body = await res.json().catch(() => null);
    if (res.ok) {
      router.replace(body.home);
      router.refresh();
      return; // keep the button disabled while the dashboard loads
    }
    setPending(false);
    const fields: Record<string, string> | undefined = body?.error?.fields;
    setError(fields ? Object.values(fields)[0] : (body?.error?.message ?? "Sign-in failed. Try again."));
  }

  return (
    <div className="grid min-h-svh bg-white lg:grid-cols-[minmax(0,28rem)_1fr]">
      <aside className="relative isolate flex flex-col justify-between gap-10 overflow-hidden bg-ink px-8 py-8 text-white lg:sticky lg:top-0 lg:h-svh lg:px-10 lg:py-10">
        <HeroBackdrop variant="panel" />
        <Brand tone="light" className="relative" />
        <div className="relative grid gap-6">
          <p className="text-[1.75rem] leading-tight font-bold tracking-tight">One sign-in for the Registry and its students.</p>
          <ul className="grid gap-3 text-sm">
            <li className="flex items-center gap-3 rounded-xl bg-white/6 px-4 py-3">
              <span className="size-2.5 shrink-0 rounded-full bg-[#6e94ff]" aria-hidden />
              <span><b className="font-semibold">Staff</b> <span className="text-[#b7c2d3]">open the Registry panel</span></span>
            </li>
            <li className="flex items-center gap-3 rounded-xl bg-white/6 px-4 py-3">
              <span className="size-2.5 shrink-0 rounded-full bg-saffron" aria-hidden />
              <span><b className="font-semibold">Students</b> <span className="text-[#b7c2d3]">open their student portal</span></span>
            </li>
          </ul>
          <p className="text-sm leading-relaxed text-[#b7c2d3]">You don&apos;t need to choose: your email decides.</p>
        </div>
        <Link href="/" className="hidden w-fit rounded-sm text-sm text-[#b7c2d3] hover:text-white lg:block">Back to the home page</Link>
      </aside>

      <main className="flex items-start justify-center px-6 py-10 lg:items-center lg:py-16">
        <div className="w-full max-w-sm">
          <h1 className="text-3xl font-bold tracking-tight text-ink">Sign in</h1>
          <p className="mt-2 mb-8 text-[15px] text-muted-foreground">Use the email address the Registry holds for you.</p>

          <div className="grid gap-8">
            <form onSubmit={onSubmit} className="grid gap-4" noValidate>
              <div className="grid gap-1.5">
                <Label htmlFor="email">Email</Label>
                <Input id="email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus className="h-11" />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="password">Password</Label>
                <Input id="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required className="h-11" />
              </div>
              {error && <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
              <Button type="submit" disabled={pending} className="h-11 text-[15px] font-semibold">{pending ? "Signing in…" : "Sign in"}</Button>
            </form>

            {demo && (
              <DemoPanel
                demo={demo}
                selected={email}
                onPick={(a, password) => { setEmail(a.email); setPassword(password); setError(null); }}
              />
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

const TAG_STYLE: Record<string, string> = {
  Deferred: "bg-amber-100 text-amber-800",
  Withdrawn: "bg-rose-100 text-rose-800",
  Completed: "bg-slate-200 text-slate-700",
};

/** Demo sign-in list (DEMO_MODE only, D-159): staff as a short list, students searchable in a scroll box. */
function DemoPanel({ demo, selected, onPick }: { demo: DemoAccounts; selected: string; onPick: (a: Demo, password: string) => void }) {
  const [q, setQ] = useState("");
  const needle = q.trim().toLowerCase();

  const groups = useMemo(
    () =>
      demo.map((g) => ({
        ...g,
        shown: needle
          ? g.accounts.filter((a) => `${a.name} ${a.email} ${a.note} ${a.tag ?? ""}`.toLowerCase().includes(needle))
          : g.accounts,
      })),
    [demo, needle],
  );
  const staff = groups.find((g) => g.label === "Staff");
  const students = groups.find((g) => g.label === "Students");

  const row = (a: Demo, password: string) => {
    const active = a.email.toLowerCase() === selected.trim().toLowerCase();
    return (
      <li key={a.email}>
        <button
          type="button"
          aria-pressed={active}
          onClick={() => onPick(a, password)}
          className={`w-full rounded-lg px-2.5 py-2 text-left transition-colors ${active ? "bg-white shadow-xs ring-1 ring-primary/40" : "hover:bg-white"}`}
        >
          <span className="flex items-center gap-2">
            <span className="truncate text-sm font-medium">{a.name}</span>
            {a.tag && <span className={`shrink-0 rounded-full px-1.5 py-px text-[11px] font-medium ${TAG_STYLE[a.tag] ?? ""}`}>{a.tag}</span>}
          </span>
          {a.note && <span className="mt-0.5 block text-xs text-muted-foreground">{a.note}</span>}
        </button>
      </li>
    );
  };

  return (
    <section aria-labelledby="demo-heading" className="rounded-xl border bg-canvas p-4">
      <h2 id="demo-heading" className="text-sm font-semibold">Demo accounts</h2>
      <p className="mt-0.5 text-xs text-muted-foreground">Choose one to fill in the form.</p>

      {staff && (
        <div className="mt-3">
          <p className="px-2.5 text-xs font-semibold text-muted-foreground uppercase">
            Staff · password <span className="text-foreground normal-case select-all">{staff.password}</span>
          </p>
          <ul className="mt-1 grid gap-0.5">{staff.accounts.map((a) => row(a, staff.password))}</ul>
        </div>
      )}

      {students && (
        <div className="mt-4">
          <p className="px-2.5 text-xs font-semibold text-muted-foreground uppercase">
            Students · {students.accounts.length} · password <span className="text-foreground normal-case select-all">{students.password}</span>
          </p>
          <div className="relative mt-2">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search name or case (e.g. overdue)"
              aria-label="Find a demo student"
              className="h-9 bg-white pr-8 pl-8 text-sm [&::-webkit-search-cancel-button]:hidden"
            />
            {q && (
              <button type="button" onClick={() => setQ("")} aria-label="Clear search" className="absolute top-1/2 right-1.5 grid size-6 -translate-y-1/2 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground">
                <X className="size-3.5" />
              </button>
            )}
          </div>
          {students.shown.length ? (
            <SidebarScroll className="scroll-light mt-2 max-h-72 overflow-y-auto overscroll-contain pr-1">
              <ul className="grid gap-0.5">{students.shown.map((a) => row(a, students.password))}</ul>
            </SidebarScroll>
          ) : (
            <p className="mt-3 px-2.5 text-xs text-muted-foreground">No student matches &ldquo;{q.trim()}&rdquo;.</p>
          )}
          {needle && students.shown.length > 0 && (
            <p className="mt-2 px-2.5 text-xs text-muted-foreground">{students.shown.length} of {students.accounts.length} shown</p>
          )}
        </div>
      )}
    </section>
  );
}
