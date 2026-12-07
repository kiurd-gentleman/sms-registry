"use client";

import { useState } from "react";
import { Field, FormError, FormSuccess, useApi } from "@/components/form-kit";
import { Input } from "@/components/ui/input";

const save = "inline-flex h-10 items-center justify-center rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-registry-deep disabled:opacity-50";

/** Name + email (D-119). Email is the sign-in, so a change says so; demo accounts keep their email. */
export function DetailsForm({ initial, locked }: { initial: { name: string; email: string }; locked: boolean }) {
  const { call, pending, error } = useApi();
  const [name, setName] = useState(initial.name);
  const [email, setEmail] = useState(initial.email);
  const [done, setDone] = useState<string | null>(null);
  const dirty = name.trim() !== initial.name || email.trim().toLowerCase() !== initial.email;
  return (
    <form
      className="grid gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setDone(null);
        const r = await call<{ changed: boolean; email: string }>("PATCH", "/api/me/profile", { name, email });
        if (r.ok) setDone(r.data.email !== initial.email ? `Saved. Sign in with ${r.data.email} from now on.` : "Your details are saved.");
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" name="name" error={error} hint="Shown on payments, marks and the audit trail.">
          <Input id="name" name="name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required maxLength={120} className="h-10" />
        </Field>
        <Field label="Email" name="email" error={error} hint={locked ? "Demo account: the email stays as shown on the sign-in page." : "You sign in with this email."}>
          <Input id="email" name="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required maxLength={254} disabled={locked} className="h-10" />
        </Field>
      </div>
      {error && !error.fields && <FormError error={error} />}
      <FormSuccess message={done} />
      <div><button type="submit" disabled={pending || !dirty} className={save}>{pending ? "Saving…" : "Save changes"}</button></div>
    </form>
  );
}
