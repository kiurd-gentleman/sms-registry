"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, FormError, FormSuccess, NativeSelect, formToObject, useApi } from "@/components/form-kit";

type Opt = { id: string; label: string };
type Initial = { id: string; fullName: string; email: string; dateOfBirth: string; yearOfStudy: number };

export function StudentForm(props: { mode: "create"; programmes: Opt[]; years: Opt[]; defaultYearId: string; onCreated?: () => void; onDone?: () => void } | { mode: "edit"; initial: Initial; onSaved?: () => void; onCancel?: () => void }) {
  const { call, pending, error } = useApi();
  const router = useRouter();
  const [saved, setSaved] = useState<string | null>(null);
  const [status, setStatus] = useState("ENROLLED");
  const [created, setCreated] = useState<{ id: string; studentNumber: string; email: string; password: string } | null>(null);
  const init = props.mode === "edit" ? props.initial : null;

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaved(null);
    const body = formToObject(e.currentTarget);
    if (props.mode === "create") {
      const r = await call<{ student: { id: string; studentNumber: string; email: string }; initialPassword: string }>("POST", "/api/students", body);
      if (r.ok) { setCreated({ id: r.data.student.id, studentNumber: r.data.student.studentNumber, email: r.data.student.email, password: r.data.initialPassword }); props.onCreated?.(); }
    } else {
      const r = await call("PATCH", `/api/students/${props.initial.id}`, body);
      if (r.ok) { if (props.onSaved) props.onSaved(); else setSaved("Details saved."); }
    }
  }

  if (created) {
    // Shown once: the plain password is not stored, so staff hand it over now (D-047).
    return (
      <div className="grid gap-4" role="status">
        <div>
          <p className="text-lg font-semibold">Enrolled as {created.studentNumber}</p>
          <p className="text-sm text-muted-foreground">Give the student these sign-in details. The password is shown only this once.</p>
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 rounded-lg border bg-muted/40 p-4 text-sm">
          <dt className="text-muted-foreground">Sign-in page</dt><dd className="font-medium">/login</dd>
          <dt className="text-muted-foreground">Email</dt><dd className="font-medium">{created.email}</dd>
          <dt className="text-muted-foreground">Temporary password</dt><dd className="text-base font-bold tracking-wide text-primary select-all">{created.password}</dd>
        </dl>
        <div className="flex flex-wrap gap-2">
          <Button type="button" onClick={() => router.push(`/staff/students/${created.id}`)}>Open the student record</Button>
          {props.mode === "create" && props.onDone && <Button type="button" variant="outline" onClick={props.onDone}>Done, back to the list</Button>}
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2" noValidate>
      <Field label="Full name" name="fullName" error={error} className="sm:col-span-2">
        <Input id="fullName" name="fullName" defaultValue={init?.fullName} required autoComplete="off" />
      </Field>
      <Field label="Email" name="email" error={error}>
        <Input id="email" name="email" type="email" defaultValue={init?.email} required />
      </Field>
      <Field label="Date of birth" name="dateOfBirth" error={error}>
        <Input id="dateOfBirth" name="dateOfBirth" type="date" defaultValue={init?.dateOfBirth} required />
      </Field>
      {props.mode === "create" && (
        <>
          <Field label="Programme" name="programmeId" error={error}>
            <NativeSelect id="programmeId" name="programmeId" defaultValue="" required>
              <option value="" disabled>Choose…</option>
              {props.programmes.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </NativeSelect>
          </Field>
          <Field label="Academic year" name="academicYearId" error={error}>
            <NativeSelect id="academicYearId" name="academicYearId" defaultValue={props.defaultYearId} required>
              {props.years.map((y) => <option key={y.id} value={y.id}>{y.label}</option>)}
            </NativeSelect>
          </Field>
          <Field label="Enrolment status" name="status" error={error} hint="Usually Enrolled; Deferred for a delayed start.">
            <NativeSelect id="status" name="status" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="ENROLLED">Enrolled</option>
              <option value="DEFERRED">Deferred</option>
            </NativeSelect>
          </Field>
          {status === "DEFERRED" && (
            <Field label="Reason for deferral" name="statusReason" error={error} className="sm:col-span-2">
              <Input id="statusReason" name="statusReason" required maxLength={500} placeholder="e.g. Starts in January for visa reasons" />
            </Field>
          )}
        </>
      )}
      <Field label="Year of study" name="yearOfStudy" error={error}>
        <Input id="yearOfStudy" name="yearOfStudy" type="number" min={1} max={10} defaultValue={init?.yearOfStudy ?? 1} />
      </Field>
      <div className="grid gap-3 sm:col-span-2">
        <FormError error={error} />
        <FormSuccess message={saved} />
        <div className="flex gap-2">
          <Button type="submit" disabled={pending}>{pending ? "Saving…" : props.mode === "create" ? "Enrol student" : "Save details"}</Button>
          {props.mode === "edit" && props.onCancel && <Button type="button" variant="ghost" onClick={props.onCancel}>Cancel</Button>}
        </div>
      </div>
    </form>
  );
}
