"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FormError, FormSuccess, useApi } from "@/components/form-kit";

export function UploadForm({ assessmentId, late }: { assessmentId: string; late: boolean }) {
  const { call, pending, error } = useApi();
  const [done, setDone] = useState<string | null>(null);
  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setDone(null);
    const form = e.currentTarget;
    const r = await call<{ version: { versionNumber: number }; late: boolean }>("POST", `/api/assessments/${assessmentId}/submissions`, new FormData(form));
    if (r.ok) {
      form.reset();
      setDone(`Uploaded as version ${r.data.version.versionNumber}${r.data.late ? " (marked late)" : ""}.`);
    }
  }
  return (
    <form onSubmit={onSubmit} className="grid gap-3">
      {late && <p className="rounded-md bg-amber-500/15 px-3 py-2 text-sm text-amber-800 dark:text-amber-300">The deadline has passed. Your work will be accepted but marked late, and you won&apos;t be able to replace it.</p>}
      <input name="file" type="file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" required className="text-sm file:mr-3 file:rounded-md file:border file:border-input file:bg-background file:px-3 file:py-1.5" />
      <p className="text-xs text-muted-foreground">PDF or DOCX, up to 10 MB.</p>
      <FormError error={error} />
      <FormSuccess message={done} />
      <div><Button type="submit" disabled={pending}>{pending ? "Uploading…" : late ? "Submit late" : "Upload"}</Button></div>
    </form>
  );
}
