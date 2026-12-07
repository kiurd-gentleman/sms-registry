"use client";

import { useState } from "react";
import { Eye, EyeOff, Lock } from "lucide-react";
import { Field, FormError, FormSuccess, useApi } from "@/components/form-kit";
import { Input } from "@/components/ui/input";

const save = "inline-flex h-10 items-center justify-center rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50";

/** Change password (D-119 staff, D-122 students): current + new + repeat, checked again on the server. Same form in both panels. */
export function PasswordForm({ locked }: { locked: boolean }) {
  const { call, pending, error } = useApi();
  const [show, setShow] = useState(false);
  const [v, setV] = useState({ current: "", next: "", confirm: "" });
  const [done, setDone] = useState<string | null>(null);
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) => setV({ ...v, [k]: e.target.value });
  const strength = v.next.length === 0 ? null : v.next.length < 8 ? { w: "w-1/4", c: "bg-band-fail", t: "Too short" } : v.next.length < 12 ? { w: "w-2/3", c: "bg-saffron", t: "OK" } : { w: "w-full", c: "bg-ok", t: "Strong" };

  if (locked) {
    return (
      <p className="flex items-start gap-3 rounded-xl bg-muted/60 px-4 py-3 text-sm text-muted-foreground">
        <Lock className="mt-0.5 size-4 shrink-0" aria-hidden />
        This is a shared demo account, so its password stays as shown on the sign-in page. Real accounts can change it here.
      </p>
    );
  }
  const type = show ? "text" : "password";
  return (
    <form
      className="grid gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setDone(null);
        const r = await call("POST", "/api/me/password", v);
        if (r.ok) { setV({ current: "", next: "", confirm: "" }); setDone("Password changed. Use the new one next time you sign in."); }
      }}
    >
      <Field label="Current password" name="current" error={error}>
        <Input id="current" name="current" type={type} value={v.current} onChange={set("current")} autoComplete="current-password" required className="h-10" />
      </Field>
      {/* One column: the cards are narrow, and side-by-side fields misalign under the hint. */}
      <div className="grid gap-4">
        <Field label="New password" name="next" error={error} hint="At least 8 characters. A short phrase is easiest to remember.">
          <Input id="next" name="next" type={type} value={v.next} onChange={set("next")} autoComplete="new-password" required minLength={8} className="h-10" />
          {strength && (
            <div className="flex items-center gap-2" aria-live="polite">
              <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted"><span className={`block h-full rounded-full transition-all ${strength.w} ${strength.c}`} /></span>
              <span className="w-16 text-xs text-muted-foreground">{strength.t}</span>
            </div>
          )}
        </Field>
        <Field label="Repeat new password" name="confirm" error={error}>
          <Input id="confirm" name="confirm" type={type} value={v.confirm} onChange={set("confirm")} autoComplete="new-password" required className="h-10" />
        </Field>
      </div>
      <button type="button" onClick={() => setShow(!show)} className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-primary hover:underline">
        {show ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}{show ? "Hide passwords" : "Show passwords"}
      </button>
      {error && !error.fields && <FormError error={error} />}
      <FormSuccess message={done} />
      <div><button type="submit" disabled={pending || !v.current || !v.next || !v.confirm} className={save}>{pending ? "Changing…" : "Change password"}</button></div>
    </form>
  );
}
