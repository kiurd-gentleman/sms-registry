import type { Agent, Status } from "./store";

export const AGENT: Record<Agent, { name: string; i: string; fg: string; bg: string }> = {
  you: { name: "You", i: "Y", fg: "text-text", bg: "bg-sunken" },
  studio: { name: "Studio", i: "S", fg: "text-muted", bg: "bg-sunken" },
  planner: { name: "Planner", i: "P", fg: "text-pl", bg: "bg-pl-soft" },
  coder: { name: "Coder", i: "C", fg: "text-co", bg: "bg-co-soft" },
  tester: { name: "Tester", i: "T", fg: "text-te", bg: "bg-te-soft" },
  docs: { name: "Docs", i: "D", fg: "text-dc", bg: "bg-dc-soft" },
};

export const STATUS: Record<Status, { label: string; cls: string }> = {
  planning: { label: "Planning", cls: "text-run bg-run-soft" },
  awaiting_plan: { label: "Plan waiting for your OK", cls: "text-warn bg-warn-soft" },
  coding: { label: "Coding", cls: "text-run bg-run-soft" },
  testing: { label: "Testing", cls: "text-run bg-run-soft" },
  documenting: { label: "Writing docs", cls: "text-run bg-run-soft" },
  review: { label: "Ready for review", cls: "text-ok bg-ok-soft" },
  merged: { label: "Merged", cls: "text-ok bg-ok-soft" },
  discarded: { label: "Discarded", cls: "text-muted bg-sunken" },
  failed: { label: "Failed", cls: "text-bad bg-bad-soft" },
  stopped: { label: "Stopped", cls: "text-warn bg-warn-soft" },
};

export const PHASE_LABEL = { plan: "Plan", code: "Code", test: "Test", docs: "Docs", review: "Review" } as const;

export function ago(iso: string) {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  return h < 24 ? `${h} h ago` : `${Math.round(h / 24)} d ago`;
}
export const time = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
export const usd = (n: number) => `$${n.toFixed(2)}`;
