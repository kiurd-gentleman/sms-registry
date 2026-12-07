"use client";

import { useState } from "react";
import { CheckCircle2, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, FormError, FormSuccess, NativeSelect, formToObject, useApi } from "@/components/form-kit";

const label = (s: string) => s[0] + s.slice(1).toLowerCase();

export function StatusForm({ studentId, current, allowed }: { studentId: string; current: string; allowed: string[] }) {
  const { call, pending, error } = useApi();
  const [next, setNext] = useState(allowed[0] ?? "");
  const [done, setDone] = useState<string | null>(null);
  if (allowed.length === 0) {
    return <p className="text-sm text-muted-foreground">{label(current)} is a final status. Re-admission is a new Registry decision, not a status change.</p>;
  }
  const needsReason = next === "DEFERRED" || next === "WITHDRAWN";
  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setDone(null);
    const r = await call<{ cancelledInstallments: number }>("POST", `/api/students/${studentId}/status`, formToObject(e.currentTarget));
    if (r.ok) setDone(r.data.cancelledInstallments ? `Status updated. ${r.data.cancelledInstallments} future installment(s) cancelled.` : "Status updated.");
  }
  return (
    <form onSubmit={onSubmit} className="grid gap-3">
      <Field label="Change status to" name="status" error={error}>
        <NativeSelect id="status" name="status" value={next} onChange={(e) => setNext(e.target.value)}>
          {allowed.map((s) => <option key={s} value={s}>{label(s)}</option>)}
        </NativeSelect>
      </Field>
      <Field label={needsReason ? "Reason (required)" : "Reason (optional)"} name="reason" error={error}>
        <Input id="reason" name="reason" placeholder={next === "WITHDRAWN" ? "e.g. Personal reasons" : next === "DEFERRED" ? "e.g. Medical deferral" : ""} />
      </Field>
      {next === "WITHDRAWN" && <p className="text-xs text-muted-foreground">Fees already due stay owed. Installments due after today are cancelled automatically.</p>}
      <FormError error={error} />
      <FormSuccess message={done} />
      <div><Button type="submit" variant={next === "WITHDRAWN" ? "destructive" : "default"} disabled={pending}>{pending ? "Saving…" : "Update status"}</Button></div>
    </form>
  );
}

export function PaymentForm({ studentId, today, maxLabel, onSaved, onCancel }: { studentId: string; today: string; maxLabel: string; onSaved: (message: string) => void; onCancel: () => void }) {
  const { call, pending, error } = useApi();
  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const body = formToObject(e.currentTarget);
    const r = await call("POST", `/api/students/${studentId}/payments`, body);
    if (r.ok) onSaved(`Payment recorded (ref ${body.reference}). The balance is updated.`);
  }
  return (
    <form onSubmit={onSubmit} className="grid gap-3 sm:grid-cols-2" noValidate>
      <Field label="Amount" name="amount" error={error} hint={`Up to ${maxLabel}, what is still owed.`}><Input id="amount" name="amount" inputMode="decimal" placeholder="1500.00" autoFocus /></Field>
      <Field label="Date received" name="receivedOn" error={error}><Input id="receivedOn" name="receivedOn" type="date" max={today} defaultValue={today} /></Field>
      <Field label="Reference" name="reference" error={error} hint="Bank or receipt reference. Must be unique."><Input id="reference" name="reference" placeholder="BT-20431" /></Field>
      <Field label="Method" name="method" error={error}>
        <NativeSelect id="method" name="method" defaultValue="BANK_TRANSFER">
          {["BANK_TRANSFER", "CARD", "CASH", "CHEQUE", "SPONSOR", "OTHER"].map((m) => <option key={m} value={m}>{label(m).replace("_", " ")}</option>)}
        </NativeSelect>
      </Field>
      <div className="grid gap-3 sm:col-span-2">
        <FormError error={error} />
        <div className="flex gap-2">
          <Button type="submit" disabled={pending}>{pending ? "Recording…" : "Record payment"}</Button>
          <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>
        </div>
      </div>
    </form>
  );
}

export function ReverseButton({ paymentId, reference }: { paymentId: string; reference: string }) {
  const { call, pending, error } = useApi();
  const [open, setOpen] = useState(false);
  if (!open) return <Button size="xs" variant="ghost" onClick={() => setOpen(true)}>Reverse</Button>;
  return (
    <form
      className="grid gap-2"
      onSubmit={async (e) => {
        e.preventDefault();
        const r = await call("POST", `/api/payments/${paymentId}/reverse`, formToObject(e.currentTarget));
        if (r.ok) setOpen(false);
      }}
    >
      <Input name="reason" aria-label={`Reason for reversing ${reference}`} placeholder="Reason, e.g. cheque bounced" autoFocus />
      <FormError error={error} />
      <div className="flex gap-2">
        <Button size="xs" variant="destructive" type="submit" disabled={pending}>Confirm reversal</Button>
        <Button size="xs" variant="ghost" type="button" onClick={() => setOpen(false)}>Cancel</Button>
      </div>
    </form>
  );
}

/** The main money action, at the top of the Fees card (D-053): a button that opens the payment form. */
/** "Record a payment" opens a dialog (D-061). Closes on success and shows the confirmation next to the button. */
export function RecordPayment({ studentId, studentName, owes, owed, today }: { studentId: string; studentName: string; owes: string; owed: string | null; today: string }) {
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  return (
    <div className="grid justify-items-start gap-2 sm:justify-items-end">
      {/* D-072: nothing owed → no payments. The server refuses too; the button just says why up front. */}
      <Button disabled={!owed} onClick={() => { setSaved(null); setOpen(true); }}>Record a payment</Button>
      {!owed && !saved && <p className="text-xs text-muted-foreground">Nothing to pay: all fees are paid.</p>}
      <FormSuccess message={saved} />
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto p-6 sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="text-lg">Record a payment</DialogTitle>
            <DialogDescription>From {studentName}. {owes}</DialogDescription>
          </DialogHeader>
          {open && owed && <PaymentForm studentId={studentId} today={today} maxLabel={owed} onSaved={(m) => { setSaved(m); setOpen(false); }} onCancel={() => setOpen(false)} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}

type FeeOption = { yearId: number; label: string; price: string; installments: number };
type Charged = { yearId: number; base: string; discount: string; reason: string; cut: boolean };

/**
 * "Fee for this student" (D-053): charge the programme price, give a scholarship/discount, or move to a changed price.
 * Opens by itself only when something needs doing (no fee yet, or the programme price has changed).
 */
export function FeeChange({ studentId, currentYearId, options, charged, money }: {
  studentId: string;
  currentYearId: number;
  options: FeeOption[];
  charged: Charged[];
  money: { locale: string; currency: string };
}) {
  const { call, pending, error } = useApi();
  const fmt = (v: string | number) => new Intl.NumberFormat(money.locale, { style: "currency", currency: money.currency }).format(Number(v));
  const [yearId, setYearId] = useState(options.some((o) => o.yearId === currentYearId) ? currentYearId : options[0]?.yearId);
  const opt = options.find((o) => o.yearId === yearId);
  const now = charged.find((c) => c.yearId === yearId);
  const [discount, setDiscount] = useState(now && Number(now.discount) > 0 ? now.discount : "");
  const [reason, setReason] = useState(now?.reason ?? "");
  const [done, setDone] = useState<string | null>(null);

  const currentOpt = options.find((o) => o.yearId === currentYearId);
  const currentCharged = charged.find((c) => c.yearId === currentYearId);
  const notCharged = Boolean(currentOpt && !currentCharged);
  const priceChanged = Boolean(currentOpt && currentCharged && !currentCharged.cut && Number(currentCharged.base) !== Number(currentOpt.price));
  const net = opt ? Math.max(0, Number(opt.price) - (Number(discount) || 0)) : 0;

  function pickYear(id: number) {
    setYearId(id);
    const c = charged.find((x) => x.yearId === id);
    setDiscount(c && Number(c.discount) > 0 ? c.discount : "");
    setReason(c?.reason ?? "");
    setDone(null);
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setDone(null);
    const r = await call("POST", `/api/students/${studentId}/fees`, { academicYearId: yearId, discount, discountReason: reason });
    if (r.ok) setDone(now ? "Fee updated. The payment plan above has been rebuilt." : "Fee charged. The payment plan is shown above.");
  }

  return (
    <details open={notCharged || priceChanged} className="group rounded-lg border">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-4">
        <span>
          <span className="font-semibold">Fee for this student</span>
          <span className="block text-sm text-muted-foreground">
            {notCharged ? <span className="text-amber-700 dark:text-amber-400">Not charged for {currentOpt!.label} yet.</span>
              : priceChanged ? <span className="text-amber-700 dark:text-amber-400">The programme price changed to {fmt(currentOpt!.price)}; this student is on {fmt(currentCharged!.base)}.</span>
              : "Give a scholarship or discount, or charge another year."}
          </span>
        </span>
        <span className="text-sm text-muted-foreground group-open:hidden">Show</span>
        <span className="hidden text-sm text-muted-foreground group-open:inline">Hide</span>
      </summary>

      <div className="grid gap-4 border-t p-4">
        {options.length === 0 ? (
          <p className="text-sm">No price is set for this student&apos;s programme. <a href="/staff/programmes" className="font-medium text-primary hover:underline">Set one on the Programmes page</a>, then come back.</p>
        ) : (
          <form onSubmit={onSubmit} className="grid gap-4" noValidate>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Year" name="academicYearId" error={error}>
                <NativeSelect id="fee-year" value={yearId} onChange={(e) => pickYear(Number(e.target.value))}>
                  {options.map((o) => <option key={o.yearId} value={o.yearId}>{o.label}{o.yearId === currentYearId ? " (current)" : ""}</option>)}
                </NativeSelect>
              </Field>
              <Field label="Scholarship or discount (optional)" name="discount" error={error}>
                <Input id="fee-discount" inputMode="decimal" placeholder="0.00" value={discount} onChange={(e) => setDiscount(e.target.value)} />
              </Field>
              <Field label="Reason for the discount" name="discountReason" error={error} hint="Required if there is a discount.">
                <Input id="fee-reason" placeholder="e.g. Merit scholarship" value={reason} onChange={(e) => setReason(e.target.value)} />
              </Field>
            </div>
            {opt && (
              <p className="rounded-md bg-muted/50 p-3 text-sm">
                Programme price {fmt(opt.price)}{Number(discount) > 0 ? ` minus ${fmt(discount)}` : ""} = <span className="font-semibold">{fmt(net)}</span>, in {opt.installments === 1 ? "one payment" : `${opt.installments} installments`}.
                {now && <span className="text-muted-foreground"> Currently charged: {fmt(Number(now.base) - Number(now.discount))}.</span>}
              </p>
            )}
            {now?.cut ? (
              <p className="text-sm text-muted-foreground">This year&apos;s plan was cut short when the student withdrew, so it can&apos;t be changed.</p>
            ) : (
              <>
                <FormError error={error} />
                <FormSuccess message={done} />
                <div><Button type="submit" disabled={pending}>{pending ? "Saving…" : now ? "Update fee" : `Charge ${fmt(net)}`}</Button></div>
                {now && <p className="text-xs text-muted-foreground">Updating rebuilds this year&apos;s payment plan. Payments already received stay on the account.</p>}
              </>
            )}
          </form>
        )}
      </div>
    </details>
  );
}

/**
 * Publish / withhold a student's results. `compact` (Results list, D-124): one-line fee warning, small buttons,
 * and a "Nothing to publish" note instead of a greyed-out Publish button.
 */
export function ReleaseControls({ studentId, draft, published, withheld, overdueFees, compact = false }: { studentId: string; draft: number; published: number; withheld: number; overdueFees: boolean; compact?: boolean }) {
  const { call, pending, error, setError } = useApi();
  const [mode, setMode] = useState<"idle" | "withhold">("idle");
  const [done, setDone] = useState<string | null>(null);
  const canPublish = draft + withheld > 0;
  const canWithhold = draft + published > 0;

  async function publish(confirmOverdue = false) {
    setDone(null);
    const r = await call<{ count: number }>("POST", `/api/students/${studentId}/results`, { action: "publish", confirmOverdue });
    if (r.ok) setDone(`${r.data.count} result(s) published. The student can now see them.`);
  }
  return (
    <div className="grid gap-3">
      {overdueFees && canPublish && (compact ? (
        <p className="flex items-center gap-1.5 text-xs font-medium text-amber-800 dark:text-amber-300"><TriangleAlert className="size-3.5 shrink-0" aria-hidden />Overdue fees: policy may require withholding.</p>
      ) : (
        <p className="rounded-md bg-amber-500/15 px-3 py-2 text-sm text-amber-800 dark:text-amber-300">This student has overdue fees. Registry policy may require withholding results.</p>
      ))}
      <div className="flex flex-wrap items-center gap-2">
        {compact && !canPublish ? (
          <span className="inline-flex h-8 items-center gap-1.5 px-1 text-sm text-muted-foreground"><CheckCircle2 className="size-4 text-emerald-600" aria-hidden />Nothing to publish</span>
        ) : (
          <Button size={compact ? "sm" : "default"} disabled={!canPublish || pending} onClick={() => publish(false)}>Publish results</Button>
        )}
        {(!compact || canWithhold) && <Button size={compact ? "sm" : "default"} variant="outline" disabled={!canWithhold || pending} onClick={() => { setError(null); setMode("withhold"); }}>Withhold results</Button>}
      </div>
      {error?.code === "OVERDUE_FEES" ? (
        <div className="grid gap-2 rounded-md border border-amber-500/40 p-3 text-sm">
          <p>{error.message}</p>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => { setError(null); setMode("withhold"); }}>Withhold: fees outstanding</Button>
            <Button size="sm" variant="ghost" onClick={() => publish(true)}>Publish anyway</Button>
          </div>
        </div>
      ) : <FormError error={error} />}
      {mode === "withhold" && (
        <form
          className="grid gap-2 rounded-md border p-3"
          onSubmit={async (e) => {
            e.preventDefault();
            const r = await call<{ count: number }>("POST", `/api/students/${studentId}/results`, { action: "withhold", ...formToObject(e.currentTarget) });
            if (r.ok) { setMode("idle"); setDone(`${r.data.count} result(s) withheld. The student sees a notice instead of the mark.`); }
          }}
        >
          <Field label="Reason" name="reason" error={error}>
            <NativeSelect id="reason" name="reason" defaultValue={overdueFees ? "FEES_OUTSTANDING" : "ADMINISTRATIVE"}>
              <option value="FEES_OUTSTANDING">Fees outstanding</option>
              <option value="ACADEMIC_MISCONDUCT">Academic misconduct investigation</option>
              <option value="MITIGATING_CIRCUMSTANCES">Mitigating circumstances pending</option>
              <option value="ADMINISTRATIVE">Administrative</option>
              <option value="OTHER">Other</option>
            </NativeSelect>
          </Field>
          <Field label="Note (optional)" name="note" error={error}><Textarea id="note" name="note" rows={2} /></Field>
          <div className="flex gap-2">
            <Button size="sm" type="submit" disabled={pending}>Confirm withhold</Button>
            <Button size="sm" variant="ghost" type="button" onClick={() => setMode("idle")}>Cancel</Button>
          </div>
        </form>
      )}
      <FormSuccess message={done} />
    </div>
  );
}
