"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useApi } from "@/components/form-kit";

const band = (m: number) => (m >= 70 ? "Distinction" : m >= 60 ? "Merit" : m >= 40 ? "Pass" : "Fail");

/** Inline grade entry. Sends the version it loaded, so a concurrent edit by someone else returns 409. */
export function GradeCell(props: { studentId: string; assessmentId: string; grade: { mark: number | null; outcome: string; version: number; resultStatus: string } | null }) {
  const { call, pending, error } = useApi();
  const g = props.grade;
  const [mark, setMark] = useState(g?.mark?.toString() ?? "");
  const [nonSub, setNonSub] = useState(g?.outcome === "NON_SUBMISSION");
  const [reason, setReason] = useState("");
  const [saved, setSaved] = useState(false);
  const published = g?.resultStatus === "PUBLISHED";
  const changed = !g || nonSub !== (g.outcome === "NON_SUBMISSION") || (!nonSub && mark !== (g.mark?.toString() ?? ""));
  const n = Number(mark);
  const preview = nonSub ? "Fail (non-submission)" : mark !== "" && Number.isInteger(n) && n >= 0 && n <= 100 ? band(n) : "";

  async function save() {
    setSaved(false);
    const r = await call("PUT", "/api/grades", {
      studentId: props.studentId, assessmentId: props.assessmentId,
      outcome: nonSub ? "NON_SUBMISSION" : "MARKED", mark: nonSub || mark === "" ? undefined : mark,
      version: g?.version, reason: reason || undefined,
    });
    if (r.ok) { setSaved(true); setReason(""); }
  }

  return (
    <div className="grid gap-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <Input aria-label="Mark" className="w-20" inputMode="numeric" value={nonSub ? "" : mark} disabled={nonSub} onChange={(e) => { setMark(e.target.value); setSaved(false); }} placeholder="0–100" />
        <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={nonSub} onChange={(e) => { setNonSub(e.target.checked); setSaved(false); }} /> Non-submission</label>
        <span className="w-28 text-xs text-muted-foreground">{preview}</span>
        <Button size="sm" variant={changed ? "default" : "ghost"} disabled={pending || !changed} onClick={save}>{pending ? "Saving…" : g ? "Update" : "Save"}</Button>
        {saved && !changed && <span className="text-xs text-emerald-700 dark:text-emerald-400">Saved</span>}
      </div>
      {published && changed && (
        <Input aria-label="Reason for changing a published result" placeholder="Reason (required: result already published)" value={reason} onChange={(e) => setReason(e.target.value)} />
      )}
      {error && <p className="text-xs text-destructive">{error.fields?.mark ?? error.fields?.reason ?? error.message}</p>}
    </div>
  );
}
