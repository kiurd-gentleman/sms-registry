"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, FormError, NativeSelect, formToObject, useApi } from "@/components/form-kit";

export function AssessmentForm({ modules }: { modules: { id: string; label: string }[] }) {
  const { call, pending, error } = useApi();
  const router = useRouter();
  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const v = formToObject(e.currentTarget);
    // datetime-local has no timezone: interpret it in the browser's zone and send an exact instant.
    const toIso = (s?: string) => (s ? new Date(s).toISOString() : undefined);
    const r = await call<{ id: string }>("POST", "/api/assessments", { ...v, deadline: toIso(v.deadline) ?? "", closesAt: toIso(v.closesAt) });
    if (r.ok) router.push(`/staff/assessments/${r.data.id}`);
  }
  return (
    <form onSubmit={onSubmit} className="grid gap-3 sm:grid-cols-2" noValidate>
      <Field label="Title" name="title" error={error} className="sm:col-span-2"><Input id="title" name="title" placeholder="Coursework 2: Query optimisation" /></Field>
      <Field label="Module" name="moduleId" error={error}>
        <NativeSelect id="moduleId" name="moduleId" defaultValue=""><option value="" disabled>Choose…</option>{modules.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</NativeSelect>
      </Field>
      <div />
      <Field label="Submission deadline" name="deadline" error={error} hint="After this, work is accepted but flagged late."><Input id="deadline" name="deadline" type="datetime-local" /></Field>
      <Field label="Final cut-off (optional)" name="closesAt" error={error} hint="After this, nothing is accepted. Leave empty for no cut-off."><Input id="closesAt" name="closesAt" type="datetime-local" /></Field>
      <Field label="Brief (optional)" name="description" error={error} className="sm:col-span-2"><Textarea id="description" name="description" rows={3} /></Field>
      <div className="grid gap-3 sm:col-span-2">
        <FormError error={error} />
        <div><Button type="submit" disabled={pending}>{pending ? "Creating…" : "Create assessment"}</Button></div>
      </div>
    </form>
  );
}
