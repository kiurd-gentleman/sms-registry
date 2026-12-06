"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

export type DecisionView = {
  id: string; agent: string; agentName: string; summary: string; why: string; before: string | null; after: string | null;
  student: { id: string; fullName: string; studentNumber: string } | null; question?: string; runId?: string; askedBy?: string; age: string;
  undo: string;
};

/** One suggested change. Review opens the decision step (D-085): Now → After, can it be undone, required reason. */
export function DecisionCard({ d, startOpen = false }: { d: DecisionView; startOpen?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(startOpen);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState<"approve" | "reject" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ ok: boolean; text: string } | null>(null);

  async function decide(kind: "approve" | "reject") {
    if (kind === "approve" && reason.trim().length < 3) { setError("Say why in a few words before approving."); return; }
    setBusy(kind);
    setError(null);
    try {
      const res = await fetch(`/api/ai/proposals/${d.id}/${kind}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ reason: reason.trim() || undefined }) });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error?.fields?.reason ?? body.error?.message ?? "Couldn't save your decision.");
      if (kind === "reject") setDone({ ok: true, text: "Nothing was changed." });
      else if (body.status === "FAILED") setDone({ ok: false, text: `The registry stopped this change: ${body.resultMessage}` });
      else setDone({ ok: true, text: "Approved and saved." });
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save your decision.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <article className="rounded-[14px] border border-ag-line bg-ag-surface p-5">
      <div className="flex flex-wrap items-start gap-3">
        <span aria-hidden className="flex size-7 shrink-0 items-center justify-center rounded-full bg-ag-warn-soft text-[13px] font-bold text-ag-warn">!</span>
        <div className="min-w-0 flex-[1_1_320px]">
          <h3 className="text-[16px] font-semibold">{d.summary}</h3>
          <p className="mt-1 text-[14px] text-ag-muted">{d.why}</p>
          <p className="mt-1.5 text-[13px] text-ag-muted">
            Suggested by the {d.agentName} agent · {d.age}
            {d.askedBy && <> · asked by {d.askedBy}</>}
            {d.runId && <> · <Link href={`/staff/ai/tasks/${d.runId}`} className="text-ag-accent no-underline">Open the task</Link></>}
          </p>
        </div>
        {!open && !done && <button type="button" onClick={() => setOpen(true)} className="inline-flex h-10 items-center rounded-lg bg-ag-accent px-4 text-[14px] font-semibold text-ag-on-accent">Review</button>}
      </div>

      {open && !done && (
        <div className="mt-4 flex flex-col gap-4 border-t border-ag-line pt-4">
          <div className="grid gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
            <div className="rounded-lg bg-ag-sunken px-4 py-3"><div className="text-[12px] text-ag-muted">Now</div><div className="font-medium">{d.before ?? "—"}</div></div>
            <span aria-hidden className="text-center text-ag-muted">→</span>
            <div className="rounded-lg border-2 border-ag-accent px-4 py-3"><div className="text-[12px] text-ag-muted">After you approve</div><div className="font-semibold">{d.after ?? "—"}</div></div>
          </div>
          <dl className="grid gap-x-4 gap-y-1 text-[14px] sm:grid-cols-[160px_1fr]">
            <dt className="text-ag-muted">Who is affected</dt>
            <dd>{d.student ? <Link href={`/staff/students/${d.student.id}`} className="text-ag-accent no-underline">{d.student.fullName} ({d.student.studentNumber})</Link> : "—"}</dd>
            <dt className="text-ag-muted">Can it be undone?</dt><dd>{d.undo}</dd>
            {d.question && <><dt className="text-ag-muted">From the question</dt><dd>“{d.question}”</dd></>}
          </dl>
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`r-${d.id}`} className="text-[14px] font-medium">Why are you deciding this way? <span className="font-normal text-ag-muted">(required to approve, saved in the Activity log)</span></label>
            <input id={`r-${d.id}`} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} placeholder="e.g. Checked the bank statement" className="h-11 rounded-lg border border-ag-line2 bg-ag-surface px-3 text-[14px] text-ag-text placeholder:text-ag-muted" />
          </div>
          {error && <p role="alert" className="text-[14px] text-ag-bad">{error}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={!!busy} onClick={() => decide("approve")} className="inline-flex h-11 items-center rounded-lg bg-ag-accent px-5 text-[15px] font-semibold text-ag-on-accent disabled:opacity-50">{busy === "approve" ? "Saving…" : "Approve change"}</button>
            <button type="button" disabled={!!busy} onClick={() => decide("reject")} className="inline-flex h-11 items-center rounded-lg border border-ag-line2 px-4 text-[15px] text-ag-text hover:bg-ag-sunken disabled:opacity-50">{busy === "reject" ? "Saving…" : "Don't change"}</button>
            <button type="button" disabled={!!busy} onClick={() => setOpen(false)} className="inline-flex h-11 items-center px-3 text-[14px] text-ag-muted hover:text-ag-text">Decide later</button>
          </div>
        </div>
      )}

      {done && <p role="status" className={`mt-4 border-t border-ag-line pt-4 text-[14px] font-medium ${done.ok ? "text-ag-ok" : "text-ag-bad"}`}>{done.text}</p>}
    </article>
  );
}
