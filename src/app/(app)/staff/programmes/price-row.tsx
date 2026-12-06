"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FormError, FormSuccess, NativeSelect, useApi } from "@/components/form-kit";
import { planInstallments, toPence } from "@/lib/installment-plan";

type Row = {
  programme: { id: string; code: string; name: string };
  price: { id: string; amount: string; installmentCount: number } | null;
  charged: number;
  outdated: number;
  missing: number;
};
type Year = { id: number; label: string; startDate: string };
type Money = { locale: string; currency: string };

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** One programme in one year: its price in plain words, who it reaches, and the two actions (D-053; on the Programmes page since D-062). */
export function PriceRow({ year, row, money, showName = true }: { year: Year; row: Row; money: Money; showName?: boolean }) {
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const fmtMoney = (pence: number) => new Intl.NumberFormat(money.locale, { style: "currency", currency: money.currency }).format(pence / 100);
  const fmtDate = (d: Date) => new Intl.DateTimeFormat(money.locale, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(d);
  const { price } = row;
  const toApply = row.missing + row.outdated;
  const plan = price ? planInstallments(toPence(price.amount) ?? 0, price.installmentCount, new Date(year.startDate)) : [];

  return (
    <section className={showName ? "rounded-lg border p-4" : "rounded-lg bg-muted/40 p-4"} aria-label={`${row.programme.code} ${year.label}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          {showName ? <h3 className="font-semibold">{row.programme.name} <span className="text-sm font-normal text-muted-foreground">({row.programme.code})</span></h3> : <p className="text-sm font-medium text-muted-foreground">Price for {year.label}</p>}
          {price ? (
            <p className="mt-0.5 text-sm">
              <span className="text-lg font-bold tabular-nums">{fmtMoney(toPence(price.amount) ?? 0)}</span> for {year.label}
              <span className="text-muted-foreground">
                {" "}· {price.installmentCount === 1 ? "paid in one go" : `paid in ${price.installmentCount} installments of about ${fmtMoney(plan[0]?.pence ?? 0)}`}
              </span>
            </p>
          ) : (
            <p className="mt-0.5 text-sm text-amber-700 dark:text-amber-400">No price set for {year.label}. New students on this programme won&apos;t be charged until you set one.</p>
          )}
        </div>
        <Button variant={price ? "outline" : "default"} size="sm" onClick={() => { setSaved(null); setEditing(true); }}>{price ? "Change price" : "Set price"}</Button>
      </div>

      {price && (
        <ul className="mt-3 grid gap-1 text-sm">
          {row.charged > 0 && <li className="text-muted-foreground">✓ {plural(row.charged, "student is", "students are")} being charged this price.</li>}
          {row.charged + row.missing + row.outdated === 0 && <li className="text-muted-foreground">No students on this programme in {year.label} yet.</li>}
          {row.missing > 0 && <li className="text-amber-700 dark:text-amber-400">● {plural(row.missing, "enrolled student has", "enrolled students have")} no fee for {year.label} yet.</li>}
          {row.outdated > 0 && <li className="text-amber-700 dark:text-amber-400">● {plural(row.outdated, "student is", "students are")} still on the old price.</li>}
        </ul>
      )}
      {price && toApply > 0 && <ApplyButton priceId={price.id} missing={row.missing} outdated={row.outdated} amount={fmtMoney(toPence(price.amount) ?? 0)} />}

      <FormSuccess message={saved} />

      {/* Price editor in a dialog (D-060); closes on save and the row shows the result */}
      <Dialog open={editing} onOpenChange={setEditing}>
        <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto p-6 sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="text-lg">{price ? "Change" : "Set"} the {row.programme.code} price for {year.label}</DialogTitle>
            <DialogDescription>{row.programme.name}. {price ? `Now ${fmtMoney(toPence(price.amount) ?? 0)} in ${price.installmentCount} ${price.installmentCount === 1 ? "payment" : "installments"}.` : "No price set yet."}</DialogDescription>
          </DialogHeader>
          {editing && (
            <PriceEditor
              programmeId={row.programme.id}
              year={year}
              initial={price}
              hasStudents={row.charged + row.outdated > 0}
              fmtMoney={fmtMoney}
              fmtDate={fmtDate}
              onClose={() => setEditing(false)}
              onSaved={(msg) => { setSaved(msg); setEditing(false); }}
            />
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}

function ApplyButton({ priceId, missing, outdated, amount }: { priceId: string; missing: number; outdated: number; amount: string }) {
  const { call, pending, error } = useApi();
  const [confirming, setConfirming] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const total = missing + outdated;
  const parts = [missing && `charge ${plural(missing, "student", "students")} ${amount}`, outdated && `move ${plural(outdated, "student", "students")} to the new price (discounts kept)`].filter(Boolean);

  async function apply() {
    setDone(null);
    const r = await call<{ charged: number; updated: number; skipped: number }>("POST", `/api/fees/programme/${priceId}/apply`);
    setConfirming(false);
    if (r.ok) {
      const { charged, updated, skipped } = r.data;
      setDone(`Done: ${charged} charged, ${updated} updated${skipped ? `, ${skipped} skipped (withdrawn, or discount bigger than the price)` : ""}.`);
    }
  }

  return (
    <div className="mt-3 grid gap-2">
      {!confirming ? (
        <div><Button size="sm" onClick={() => setConfirming(true)}>Apply to {plural(total, "student", "students")}</Button></div>
      ) : (
        <div className="grid gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
          <p>This will {parts.join(" and ")}. Their payment plans are rebuilt; payments already received stay on their accounts.</p>
          <div className="flex gap-2">
            <Button size="sm" onClick={apply} disabled={pending}>{pending ? "Applying…" : "Yes, apply"}</Button>
            <Button size="sm" variant="ghost" onClick={() => setConfirming(false)}>Cancel</Button>
          </div>
        </div>
      )}
      <FormError error={error} />
      <FormSuccess message={done} />
    </div>
  );
}

function PriceEditor({ programmeId, year, initial, hasStudents, fmtMoney, fmtDate, onClose, onSaved }: {
  programmeId: string;
  year: Year;
  initial: Row["price"];
  hasStudents: boolean;
  fmtMoney: (pence: number) => string;
  fmtDate: (d: Date) => string;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const { call, pending, error } = useApi();
  const [amount, setAmount] = useState(initial?.amount ?? "");
  const [count, setCount] = useState(initial?.installmentCount ?? 3);
  const pence = toPence(amount);
  const plan = pence ? planInstallments(pence, count, new Date(year.startDate)) : [];

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const r = await call("PUT", "/api/fees/programme", { programmeId, academicYearId: year.id, amount, installmentCount: count });
    if (r.ok) onSaved(hasStudents || initial ? "Price saved. Students already charged keep their old amount: if an Apply button appears above, press it to move them to the new price." : "Price saved. Students you enrol from now on will be charged this.");
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-4" noValidate>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={`Price for ${year.label}`} name="amount" error={error} hint="The full year, before any scholarship.">
          <Input id={`amount-${programmeId}`} name="amount" inputMode="decimal" placeholder="9250.00" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus />
        </Field>
        <Field label="How many installments?" name="installmentCount" error={error}>
          <NativeSelect id={`count-${programmeId}`} name="installmentCount" value={count} onChange={(e) => setCount(Number(e.target.value))}>
            {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n === 1 ? "1 (pay in full)" : n}</option>)}
          </NativeSelect>
        </Field>
      </div>

      <div className="rounded-md bg-muted/50 p-3 text-sm">
        <p className="font-medium">What a student will pay</p>
        {plan.length === 0 ? <p className="text-muted-foreground">Enter a price to see the plan.</p> : (
          <ol className="mt-1 grid gap-0.5 sm:grid-cols-2">
            {plan.map((p) => <li key={p.sequence} className="tabular-nums">{p.sequence}. {fmtMoney(p.pence)} <span className="text-muted-foreground">due {fmtDate(p.dueDate)}</span></li>)}
          </ol>
        )}
      </div>

      {initial && hasStudents && <p className="text-xs text-muted-foreground">Students already charged keep their current amount until you press Apply.</p>}
      <FormError error={error} />
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save price"}</Button>
        <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
      </div>
    </form>
  );
}
