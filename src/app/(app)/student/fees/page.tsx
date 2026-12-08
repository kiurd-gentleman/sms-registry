import { Breadcrumbs } from "@/components/breadcrumbs";
import { FeeRing } from "@/components/fee-ring";
import { Pagination } from "@/components/pagination";
import { pageStudent } from "@/lib/session";
import { paginate, pageParam } from "@/lib/pagination";
import { formatDate, formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getStudentAccount } from "@/server/fees";

export const metadata = { title: "Fees" };

const pill = "inline-block rounded-full px-2.5 py-0.5 text-xs font-bold whitespace-nowrap";
const METHOD: Record<string, string> = { BANK_TRANSFER: "Bank transfer", CARD: "Card", CASH: "Cash", CHEQUE: "Cheque", SPONSOR: "Sponsor", OTHER: "Other" };

/**
 * Student Fees page (D-109): read-only view of the same account staff see (FEES.md). Totals, every year's plan
 * with each installment's state, and payments received. Students can't pay here; the Registry records payments.
 */
export default async function MyFeesPage(props: PageProps<"/student/fees">) {
  const me = await pageStudent();
  const sp = await props.searchParams;
  const account = await getStudentAccount(me.id);
  const t = account.totals;
  const paidShare = t.due.gt(0) ? Math.min(100, Math.max(0, Math.round(t.paid.div(t.due).mul(100).toNumber()))) : 100;
  const all = account.schedule.flatMap((a) => a.installments);
  const next = all.find((i) => !i.cancelledAt && i.unpaid.gt(0) && !i.isOverdue && !i.isOnHold);
  const plans = [...account.schedule].reverse();
  const payments = paginate([...account.payments].reverse(), pageParam(sp.page));

  return (
    <div className="grid gap-6">
      <Breadcrumbs items={[{ label: "Home", href: "/student" }, { label: "Fees" }]} />
      <header>
        <h1 className="text-3xl font-extrabold tracking-tight">My fees</h1>
        <p className="mt-1 max-w-3xl text-muted-foreground">What you&apos;ve been charged, what you&apos;ve paid and what&apos;s still due. Money you pay clears your oldest installment first. To pay, contact the Registry.</p>
      </header>

      <section aria-label="Summary" className="grid items-center gap-6 rounded-2xl border bg-card p-5 sm:p-6 md:grid-cols-[auto_1fr]">
        <FeeRing share={paidShare} />
        <div className="grid gap-4">
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Stat label="Charged" value={formatMoney(t.due)} />
            <Stat label="Paid" value={formatMoney(t.paid)} />
            <Stat label={t.balance.isNegative() ? "In credit" : "Still to pay"} value={formatMoney(t.balance.abs())} tone={t.balance.isNegative() ? "text-ok" : undefined} />
            <Stat label="Overdue" value={formatMoney(t.overdue)} tone={t.overdue.gt(0) ? "text-destructive" : undefined} />
          </dl>
          {t.overdue.gt(0) ? (
            <p className="rounded-xl bg-destructive/10 px-4 py-3 text-sm font-semibold text-destructive">
              {formatMoney(t.overdue)} is overdue, the oldest by {t.worstDays} {t.worstDays === 1 ? "day" : "days"}. Please pay or contact the Registry.
            </p>
          ) : t.onHold.gt(0) ? (
            <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800">Your studies are deferred, so {formatMoney(t.onHold)} that has passed its due date is on hold, not overdue. It becomes due again when you return. Contact the Registry with any questions.</p>
          ) : next ? (
            <p className="rounded-xl bg-saffron-tint px-4 py-3 text-sm font-semibold text-[#8a5300]">Next: {formatMoney(next.unpaid)} due {formatDate(next.dueDate)}.</p>
          ) : (
            <p className="rounded-xl bg-[#e6f4ea] px-4 py-3 text-sm font-semibold text-[#2f6b47]">Nothing is due right now.</p>
          )}
        </div>
      </section>

      <section aria-labelledby="plans-h" className="grid gap-4">
        <h2 id="plans-h" className="text-xl font-extrabold">Payment plans</h2>
        {plans.length === 0 && <p className="rounded-2xl border bg-card px-5 py-6 text-muted-foreground">No fees have been charged yet.</p>}
        {plans.map((plan) => {
          const firstUnpaid = plan.installments.find((i) => !i.cancelledAt && i.unpaid.gt(0) && !i.isOnHold);
          const cut = plan.installments.some((i) => i.cancelledAt);
          return (
            <article key={plan.id} className="rounded-2xl border bg-card p-5 sm:p-6">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <h3 className="text-lg font-extrabold">{plan.academicYear.label}</h3>
                <p className="text-sm text-muted-foreground tabular-nums">
                  {plan.discountAmount.gt(0) ? (
                    <>{formatMoney(plan.baseAmount)} − {formatMoney(plan.discountAmount)} discount{plan.discountReason ? ` (${plan.discountReason})` : ""} = <b className="text-foreground">{formatMoney(plan.netAmount)}</b></>
                  ) : <b className="text-foreground">{formatMoney(plan.netAmount)}</b>}
                  {" "}in {plan.installments.length} {plan.installments.length === 1 ? "installment" : "installments"}
                </p>
              </div>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[520px] text-sm">
                  <thead>
                    <tr className="border-b text-left text-xs font-bold tracking-wide text-muted-foreground uppercase">
                      <th className="py-2 pr-3 font-bold">Installment</th>
                      <th className="py-2 pr-3 font-bold">Due</th>
                      <th className="py-2 pr-3 text-right font-bold">Amount</th>
                      <th className="py-2 pr-3 text-right font-bold">Still to pay</th>
                      <th className="py-2 font-bold">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {plan.installments.map((i) => {
                      const st = i.cancelledAt ? { l: "Cancelled", c: "bg-muted text-muted-foreground" }
                        : i.unpaid.isZero() ? { l: "Paid", c: "bg-[#e6f4ea] text-[#2f6b47]" }
                        : i.isOverdue ? { l: `Overdue ${i.daysOverdue} ${i.daysOverdue === 1 ? "day" : "days"}`, c: "bg-destructive/10 text-destructive" }
                        : i.isOnHold ? { l: "On hold (deferred)", c: "bg-amber-50 text-amber-800" }
                        : i === firstUnpaid ? { l: "Next", c: "bg-saffron-tint text-[#8a5300]" }
                        : { l: "Not due yet", c: "bg-muted text-muted-foreground" };
                      return (
                        <tr key={i.id} className={cn("border-b last:border-0", i.cancelledAt && "text-muted-foreground")}>
                          <td className={cn("py-2.5 pr-3", i.cancelledAt && "line-through")}>{i.sequence} of {plan.installments.length}</td>
                          <td className={cn("py-2.5 pr-3 tabular-nums", i.cancelledAt && "line-through")}>{formatDate(i.dueDate)}</td>
                          <td className={cn("py-2.5 pr-3 text-right tabular-nums", i.cancelledAt && "line-through")}>{formatMoney(i.amount)}</td>
                          <td className="py-2.5 pr-3 text-right font-semibold tabular-nums">{i.cancelledAt ? "–" : formatMoney(i.unpaid)}</td>
                          <td className="py-2.5"><span className={cn(pill, st.c)}>{st.l}</span></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {cut && <p className="mt-3 text-[13px] text-muted-foreground">Cancelled installments aren&apos;t owed. They were cancelled when your enrolment status changed.</p>}
            </article>
          );
        })}
      </section>

      <section aria-labelledby="pay-h" className="rounded-2xl border bg-card p-5 sm:p-6">
        <h2 id="pay-h" className="text-xl font-extrabold">Payments received</h2>
        {account.payments.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">No payments yet.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[480px] text-sm">
              <thead>
                <tr className="border-b text-left text-xs font-bold tracking-wide text-muted-foreground uppercase">
                  <th className="py-2 pr-3 font-bold">Date</th>
                  <th className="py-2 pr-3 font-bold">Reference</th>
                  <th className="py-2 pr-3 font-bold">Method</th>
                  <th className="py-2 text-right font-bold">Amount</th>
                </tr>
              </thead>
              <tbody>
                {payments.items.map((p) => {
                  const rev = p.type === "REVERSAL";
                  return (
                    <tr key={p.id} className="border-b last:border-0">
                      <td className="py-2.5 pr-3 tabular-nums">{formatDate(p.receivedOn)}</td>
                      <td className="py-2.5 pr-3">
                        <span className="font-mono text-[13px]">{p.reference}</span>
                        {rev && <span className="block text-xs text-muted-foreground">Correction{p.note ? `: ${p.note}` : ""}</span>}
                        {p.reversedBy && <span className="block text-xs text-muted-foreground">Reversed by {p.reversedBy.reference}</span>}
                      </td>
                      <td className="py-2.5 pr-3">{p.method ? METHOD[p.method] : "–"}</td>
                      <td className={cn("py-2.5 text-right font-semibold tabular-nums", rev && "text-destructive")}>{rev ? "−" : ""}{formatMoney(p.amount)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <Pagination info={payments.info} path="/student/fees" params={sp} noun="payments" />
      </section>
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div>
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className={cn("text-xl font-extrabold tabular-nums", tone)}>{value}</dd>
    </div>
  );
}
