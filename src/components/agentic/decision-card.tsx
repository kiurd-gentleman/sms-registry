"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

export type DecisionView = {
  id: string; agent: string; agentName: string; summary: string; why: string; before: string | null; after: string | null;
  student: { id: string; fullName: string; studentNumber: string } | null; question?: string; runId?: string; askedBy?: string; age: string;
  undo: string;
};

/**
 * A change an agent suggested BEFORE the assistant became look-only (D-162). It can't be approved any more (the server
 * refuses); staff can only dismiss it, and make the change themselves on the registry page if it's still needed.
 */
export function DecisionCard({ d }: { d: DecisionView }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function dismiss() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/ai/proposals/${d.id}/reject`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ reason: "Dismissed: the assistant is look-only" }) });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error?.message ?? "Couldn't dismiss it.");
      setDone(true);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't dismiss it.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="rounded-[14px] border border-ag-line bg-ag-surface p-5">
      <div className="flex flex-wrap items-start gap-3">
        <span aria-hidden className="flex size-7 shrink-0 items-center justify-center rounded-full bg-ag-sunken text-[13px] font-bold text-ag-muted">i</span>
        <div className="min-w-0 flex-[1_1_320px]">
          <h3 className="text-[16px] font-semibold">{d.summary}</h3>
          <p className="mt-1 text-[14px] text-ag-muted">{d.why}</p>
          <p className="mt-1.5 text-[13px] text-ag-muted">
            Suggested earlier by the {d.agentName} agent · {d.age}
            {d.student && <> · <Link href={`/staff/students/${d.student.id}`} className="text-ag-accent no-underline">{d.student.fullName}</Link></>}
            {d.runId && <> · <Link href={`/staff/ai/tasks/${d.runId}`} className="text-ag-accent no-underline">Open the task</Link></>}
          </p>
          <p className="mt-2 text-[14px]">The assistant now only looks things up, so this can&apos;t be approved here. If it&apos;s still needed, make the change yourself on the registry page.</p>
        </div>
        {!done && (
          <button type="button" disabled={busy} onClick={dismiss} className="inline-flex h-10 items-center rounded-lg border border-ag-line2 px-4 text-[14px] text-ag-text hover:bg-ag-sunken disabled:opacity-50">{busy ? "Dismissing…" : "Dismiss"}</button>
        )}
      </div>
      {error && <p role="alert" className="mt-3 text-[14px] text-ag-bad">{error}</p>}
      {done && <p role="status" className="mt-4 border-t border-ag-line pt-4 text-[14px] font-medium text-ag-ok">Dismissed. Nothing was changed.</p>}
    </article>
  );
}
