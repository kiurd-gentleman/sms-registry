import Link from "next/link";
import type { Build, BuildEvent, Check, Phase } from "@/lib/store";
import { PHASES } from "@/lib/store";
import { AGENT, PHASE_LABEL, STATUS, time } from "@/lib/meta";

export function Page({ crumbs, title, sub, actions, children }: { crumbs?: React.ReactNode; title: string; sub?: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode }) {
  return (
    <main className="mx-auto max-w-[1180px] px-7 py-6">
      {crumbs && <div className="mb-2 text-[13px] text-muted">{crumbs}</div>}
      <div className="mb-5 flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-[22px] font-semibold tracking-tight">{title}</h1>
          {sub && <div className="mt-1 text-muted">{sub}</div>}
        </div>
        {actions}
      </div>
      {children}
    </main>
  );
}

export function Card({ title, right, children, className = "" }: { title?: React.ReactNode; right?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-xl border border-line bg-panel ${className}`}>
      {title && <div className="flex items-center gap-2 border-b border-line px-4 py-2.5"><h2 className="flex-1 text-[13px] font-semibold">{title}</h2>{right}</div>}
      <div className="p-4">{children}</div>
    </section>
  );
}

export const Pill = ({ cls, children }: { cls: string; children: React.ReactNode }) => (
  <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${cls}`}>{children}</span>
);

export const StatusPill = ({ b, interrupted }: { b: Build; interrupted?: boolean }) =>
  interrupted ? <Pill cls="text-warn bg-warn-soft">Interrupted</Pill> : <Pill cls={STATUS[b.status].cls}>{["planning", "coding", "testing", "documenting"].includes(b.status) && <span className="pulse size-1.5 rounded-full bg-current" />}{STATUS[b.status].label}</Pill>;

/** 5 segments: done = accent, current = run (warn when waiting on you), later = line. */
export function PhaseBar({ b, labels = false }: { b: Build; labels?: boolean }) {
  const cur = PHASES.indexOf(b.phase);
  const done = b.status === "merged";
  const waiting = b.status === "awaiting_plan" || b.status === "review";
  return (
    <div>
      <div className="flex gap-1" role="img" aria-label={`Phase: ${PHASE_LABEL[b.phase]}`}>
        {PHASES.map((p: Phase, i) => (
          <span key={p} className={`h-1.5 flex-1 rounded-full ${done || i < cur ? "bg-accent" : i === cur ? (b.status === "failed" ? "bg-bad" : waiting ? "bg-warn" : "bg-run") : "bg-line"}`} />
        ))}
      </div>
      {labels && <div className="mt-1.5 flex gap-1 text-[11px] text-muted">{PHASES.map((p, i) => <span key={p} className={`flex-1 ${i === cur ? "font-semibold text-text" : ""}`}>{PHASE_LABEL[p]}</span>)}</div>}
    </div>
  );
}

export const AgentBadge = ({ a }: { a: BuildEvent["agent"] }) => (
  <span aria-hidden className={`flex size-6 shrink-0 items-center justify-center rounded-md font-mono text-[11px] font-bold ${AGENT[a].fg} ${AGENT[a].bg}`}>{AGENT[a].i}</span>
);

export function EventRow({ e }: { e: BuildEvent }) {
  const tone = e.kind === "error" ? "text-bad" : e.kind === "gate" ? "text-warn" : "";
  return (
    <li className="flex gap-3 py-2">
      <AgentBadge a={e.agent} />
      <div className="min-w-0 flex-1">
        <div className={`text-[13px] ${tone}`}><span className={`mr-1.5 font-semibold ${AGENT[e.agent].fg}`}>{AGENT[e.agent].name}</span>{e.text}</div>
        {e.meta && <div className="mt-0.5 font-mono text-xs break-all text-muted">{e.meta}</div>}
        {e.code && <pre className="mt-1.5 max-h-48 overflow-auto rounded-md border border-line bg-code p-2 font-mono text-xs whitespace-pre-wrap text-muted">{e.code}</pre>}
      </div>
      <time className="shrink-0 font-mono text-[11px] text-faint">{time(e.t)}</time>
    </li>
  );
}

export function CheckList({ checks }: { checks: Check[] }) {
  if (!checks.length) return <p className="text-muted">Not run yet.</p>;
  return (
    <ul className="divide-y divide-line">
      {checks.map((c) => (
        <li key={c.name} className="flex items-center gap-2.5 py-2">
          <span aria-hidden className={`font-mono font-bold ${c.ok === true ? "text-ok" : c.ok === false ? "text-bad" : "text-faint"}`}>{c.ok === true ? "✓" : c.ok === false ? "✕" : "–"}</span>
          <span className="flex-1">{c.name}</span>
          <span className={`text-xs ${c.ok === false ? "text-bad" : "text-muted"}`}>{c.summary}{c.ms ? ` · ${Math.round(c.ms / 1000)} s` : ""}</span>
        </li>
      ))}
    </ul>
  );
}

export function BuildRow({ b, interrupted, href }: { b: Build; interrupted?: boolean; href?: string }) {
  return (
    <Link href={href ?? `/builds/${b.id}`} className="grid gap-3 px-4 py-3 hover:bg-raised md:grid-cols-[1fr_220px_auto] md:items-center">
      <div className="min-w-0">
        <div className="truncate font-semibold">{b.title}</div>
        <div className="truncate font-mono text-xs text-muted">{b.branch}</div>
      </div>
      <PhaseBar b={b} />
      <StatusPill b={b} interrupted={interrupted} />
    </Link>
  );
}

export const Empty = ({ children }: { children: React.ReactNode }) => <p className="px-4 py-6 text-center text-muted">{children}</p>;
export { btn, input } from "./styles";
