"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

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
      <form onSubmit={(e) => { e.preventDefault(); ask(q); }} className={`flex flex-wrap items-stretch gap-2 rounded-[14px] border border-ag-line2 bg-ag-surface p-2 focus-within:border-ag-accent ${compact ? "" : "shadow-[0_1px_2px_rgba(0,0,0,.04)]"}`}>
        <label htmlFor={compact ? "followup" : "ask"} className="sr-only">{compact ? "Ask a follow-up" : "What do you need?"}</label>
        <textarea
          id={compact ? "followup" : "ask"}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); ask(q); } }}
          rows={compact ? 1 : 2}
          disabled={!enabled || busy}
          placeholder={enabled ? (placeholder ?? "e.g. Which MBA students are more than 30 days late on fees?") : "Asking is switched off right now"}
          className="min-h-11 flex-[1_1_300px] resize-none bg-transparent px-3 py-2.5 text-[16px] text-ag-text outline-none placeholder:text-ag-muted disabled:opacity-60"
        />
        <button type="submit" disabled={!enabled || busy || q.trim().length < 5} className="h-11 self-end rounded-lg bg-ag-accent px-5 text-[15px] font-semibold text-ag-on-accent disabled:opacity-50">
          {busy ? "Sending…" : compact ? "Ask" : "Ask the agents"}
        </button>
      </form>
      {!enabled && disabledWhy && <p role="status" className="text-[14px] text-ag-warn">{disabledWhy} Everything else here still works.</p>}
      {error && <p role="alert" className="text-[14px] text-ag-bad">{error}</p>}
      {examples.length > 0 && (
        <div className="flex flex-wrap gap-2" aria-label="Example questions">
          {examples.map((e) => (
            <button key={e.q} type="button" disabled={!enabled || busy} onClick={() => setQ(e.q)} className="min-h-10 rounded-full border border-ag-line2 bg-ag-surface px-3.5 text-left text-[14px] text-ag-text hover:bg-ag-sunken disabled:opacity-50">
              <span className="text-ag-muted">{e.area} · </span>{e.q}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
