import { Breadcrumbs } from "@/components/breadcrumbs";
import { AGENT_META } from "./meta";

/** Staff breadcrumbs (D-064), starting at Home → AI assistant. */
export function TopBar({ trail }: { trail: { label: string; href?: string }[] }) {
  return <Breadcrumbs items={[{ label: "Home", href: "/staff" }, ...trail]} />;
}

export function Page({ children, wide }: { children: React.ReactNode; wide?: boolean }) {
  return <div className={`mt-1 flex flex-col gap-6 ${wide ? "" : "max-w-[1100px]"}`}>{children}</div>;
}

export function PageHead({ title, sub, action }: { title: string; sub?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <header className="flex flex-wrap items-end gap-4">
      <div className="min-w-0 flex-[1_1_380px]">
        <h1 className="text-3xl font-bold tracking-tight text-primary">{title}</h1>
        {sub && <p className="mt-1 text-ag-muted">{sub}</p>}
      </div>
      {action}
    </header>
  );
}

export function AgentChip({ agent, size = 24 }: { agent: string; size?: number }) {
  const m = AGENT_META[agent] ?? AGENT_META.coordinator;
  return (
    <span title={`${m.name} agent`} style={{ width: size, height: size }} className={`inline-flex shrink-0 items-center justify-center rounded-md text-[11px] font-bold ${m.bg} ${m.fg}`}>
      <span aria-hidden>{m.letter}</span>
      <span className="sr-only">{m.name} agent</span>
    </span>
  );
}

export function StatusDot({ icon, label, fg, bg }: { icon: string; label: string; fg: string; bg: string }) {
  return (
    <span className={`inline-flex items-center gap-2 text-[14px] ${fg}`}>
      <span aria-hidden className={`flex size-5 items-center justify-center rounded-full text-[11px] font-bold ${bg}`}>{icon}</span>
      {label}
    </span>
  );
}

export const card = "rounded-[14px] border border-ag-line bg-ag-surface";
export const btnPrimary = "inline-flex h-11 items-center justify-center rounded-lg bg-ag-accent px-[18px] text-[15px] font-semibold text-ag-on-accent no-underline disabled:opacity-50";
export const btnSecondary = "inline-flex h-10 items-center justify-center rounded-lg border border-ag-line2 bg-transparent px-3.5 text-[14px] text-ag-text no-underline hover:bg-ag-sunken disabled:opacity-50";
export const field = "h-11 rounded-lg border border-ag-line2 bg-ag-surface px-3 text-[14px] text-ag-text placeholder:text-ag-muted";

const tz = process.env.APP_TIMEZONE ?? "Europe/London";
const locale = process.env.APP_LOCALE ?? "en-GB";
export const timeOf = (d: Date) => new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit", timeZone: tz }).format(d);
export function dayLabel(d: Date) {
  const key = (x: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(x);
  const today = key(new Date());
  const yesterday = key(new Date(Date.now() - 86_400_000));
  const k = key(d);
  if (k === today) return "Today";
  if (k === yesterday) return "Yesterday";
  return new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "short", timeZone: tz }).format(d);
}
/** Group items by their day label, keeping order. */
export function byDay<T>(items: T[], date: (t: T) => Date) {
  const groups: { label: string; items: T[] }[] = [];
  for (const it of items) {
    const label = dayLabel(date(it));
    const g = groups.at(-1);
    if (g?.label === label) g.items.push(it);
    else groups.push({ label, items: [it] });
  }
  return groups;
}
