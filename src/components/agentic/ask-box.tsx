"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowUp, Sparkles } from "lucide-react";

/** The big "What do you need?" box. Sends the question, then opens the new task. */
export function AskBox({ enabled, disabledWhy, examples = [], followUpOf, placeholder, compact }: {
  enabled: boolean; disabledWhy?: string; examples?: { area: string; q: string }[]; /** task id this follows up (D-094) */ followUpOf?: string; placeholder?: string; compact?: boolean;
}) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function ask(text: string) {
    const question = text.trim();
    if (question.length < 5 || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/ai/runs", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ question, followUpOf }) });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error?.fields?.question ?? body.error?.message ?? "Couldn't send your question.");
      router.push(`/staff/ai/tasks/${body.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't send your question.");
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <form
        onSubmit={(e) => { e.preventDefault(); ask(q); }}
        className={`ag-composer rounded-2xl border border-ag-line2 bg-ag-surface transition-[border-color,box-shadow] focus-within:border-ag-accent focus-within:shadow-[0_0_0_4px_color-mix(in_oklab,var(--ag-accent)_14%,transparent)] ${compact ? "" : "shadow-[0_1px_2px_rgba(16,24,40,.04),0_8px_24px_-12px_rgba(16,24,40,.12)]"}`}
      >
        <label htmlFor={compact ? "followup" : "ask"} className="sr-only">{compact ? "Ask a follow-up" : "What do you need?"}</label>
        <div className={`flex gap-3 px-4 ${compact ? "pt-3" : "pt-4"}`}>
          {!compact && <Sparkles className="mt-1 size-5 shrink-0 text-ag-accent" aria-hidden />}
          <textarea
            id={compact ? "followup" : "ask"}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); ask(q); } }}
            rows={compact ? 1 : 2}
            disabled={!enabled || busy}
            placeholder={enabled ? (placeholder ?? "e.g. Which MBA students are more than 30 days late on fees?") : "Asking is switched off right now"}
            className="min-h-8 w-full flex-1 resize-none bg-transparent py-0.5 text-[16px] leading-relaxed text-ag-text placeholder:text-ag-muted disabled:cursor-not-allowed disabled:opacity-60"
          />
        </div>
        <div className="flex items-center justify-between gap-3 px-3 pt-2 pb-3 pl-4">
          <p className="hidden text-[13px] text-ag-muted sm:block">
            <kbd className="rounded border border-ag-line bg-ag-sunken px-1.5 py-px font-sans text-[12px]">Enter</kbd> to send ·{" "}
            <kbd className="rounded border border-ag-line bg-ag-sunken px-1.5 py-px font-sans text-[12px]">Shift</kbd> +{" "}
            <kbd className="rounded border border-ag-line bg-ag-sunken px-1.5 py-px font-sans text-[12px]">Enter</kbd> for a new line
          </p>
          <button
            type="submit"
            disabled={!enabled || busy || q.trim().length < 5}
            className="ml-auto inline-flex h-10 items-center gap-2 rounded-xl bg-ag-accent px-4 text-[15px] font-semibold text-ag-on-accent transition-colors hover:brightness-110 disabled:cursor-not-allowed disabled:bg-ag-sunken disabled:text-ag-muted disabled:hover:brightness-100"
          >
            {busy ? "Sending…" : compact ? "Ask" : "Ask the agents"}
            {!busy && <ArrowUp className="size-4" aria-hidden />}
          </button>
        </div>
      </form>
      {!enabled && disabledWhy && <p role="status" className="text-[14px] text-ag-warn">{disabledWhy} Everything else here still works.</p>}
      {error && <p role="alert" className="text-[14px] text-ag-bad">{error}</p>}
      {examples.length > 0 && (
        <div className="flex flex-wrap gap-2 pt-1" aria-label="Example questions">
          {examples.map((e) => (
            <button key={e.q} type="button" disabled={!enabled || busy} onClick={() => setQ(e.q)} className="min-h-9 rounded-full border border-ag-line bg-ag-surface px-3.5 text-left text-[14px] text-ag-text transition-colors hover:border-ag-accent hover:bg-ag-accent-soft disabled:opacity-50">
              <span className="font-semibold text-ag-accent">{e.area}</span><span className="text-ag-muted"> · </span>{e.q}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
