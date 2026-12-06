"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const BUILD = [
  { href: "/", label: "Builds", g: "▤" },
  { href: "/new", label: "New build", g: "+" },
  { href: "/review", label: "Ready for review", g: "✓", badge: true },
];
const PROJECT = [
  { href: "/history", label: "History", g: "↺" },
  { href: "/settings", label: "Settings & guardrails", g: "⋮" },
];

export function Rail({ review }: { review: number }) {
  const path = usePathname();
  const on = (h: string) => (h === "/" ? path === "/" : path.startsWith(h));
  const item = (it: { href: string; label: string; g: string; badge?: boolean }) => (
    <Link key={it.href} href={it.href} aria-current={on(it.href) ? "page" : undefined}
      className={`flex min-h-9 items-center gap-2.5 rounded-lg px-2.5 text-sm ${on(it.href) ? "bg-raised font-semibold text-text shadow-[0_0_0_1px_var(--line2)]" : "text-muted hover:bg-raised hover:text-text"}`}>
      <span aria-hidden className="w-4 text-center font-mono text-muted">{it.g}</span>
      <span className="flex-1">{it.label}</span>
      {it.badge && review > 0 && <span className="rounded-full bg-warn px-1.5 text-[11px] font-bold leading-[18px] text-bg">{review}</span>}
    </Link>
  );
  return (
    <nav aria-label="Dev Studio" className="flex flex-col gap-0.5 p-3 md:sticky md:top-0 md:h-screen">
      <Link href="/" className="mb-4 flex items-center gap-2.5 px-2 pt-1">
        <span aria-hidden className="flex size-7 items-center justify-center rounded-md bg-accent font-mono text-[13px] font-bold text-on-accent">&gt;_</span>
        <span><span className="block font-semibold tracking-tight">Dev Studio</span><span className="block text-[11px] text-muted">SMS Registry · developer</span></span>
      </Link>
      <div className="px-2.5 py-1.5 text-[11px] font-semibold tracking-wider text-faint uppercase">Build</div>
      {BUILD.map(item)}
      <div className="px-2.5 pt-3.5 pb-1.5 text-[11px] font-semibold tracking-wider text-faint uppercase">Project</div>
      {PROJECT.map(item)}
      <div className="mt-auto hidden rounded-[10px] border border-line p-3 text-xs text-muted md:block">
        <div className="mb-0.5 font-semibold text-text">Safe by design</div>
        Runs on this machine only. Agents work on their own branch and folder. Nothing reaches <span className="font-mono">main</span> until you merge.
      </div>
    </nav>
  );
}
