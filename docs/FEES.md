# Fees: how it works (full reference)
_Source of truth for fee/payment logic. Update in the same turn as any fee change._
Decisions: D-001, D-002, D-004, D-020..D-022, D-024, D-053. Code root: `student-management-system/src/`.

## 1. Brief → implementation
| Brief | How |
|---|---|
| Assign a fee per student based on programme | `ProgrammeFee` price list → copied to `FeeAssignment` at enrolment → split into `Installment`s |
| Record payments: amount, date, reference | `Payment` rows, append-only; reference unique; mistakes = `REVERSAL` rows |
| Outstanding balance in real time | Never stored: Σ active installments − payments + reversals, computed on read |
| Flag overdue on Registry dashboard | SQL `installment_status(as_of)`; `overdueReport()` on `/staff` and `/staff/fees` |

## 2. Data
| Table | Holds | Notes |
|---|---|---|
| `programme_fees` | programme + year → amount, installmentCount (1–12) | One per programme per year (upsert). Editing it changes NO student by itself |
| `fee_assignments` | student + year → base, discount, reason, net, `programmeFeeId` | Unique (student, year). CHECK net = base − discount; reason required if discount > 0 |
| `installments` | sequence, dueDate, amount, `cancelledAt`/`cancelReason` | Sum = net. Cancelled on withdrawal (D-022) |
| `payments` | PAYMENT / REVERSAL, amount, receivedOn, reference (unique), method, note | Trigger blocks UPDATE/DELETE (D-004) |

## 3. Files
| File | Does |
|---|---|
| `lib/installment-plan.ts` | `planInstallments(pence, n, start)`, `toPence()`. Pure; used by server and the browser preview |
| `server/fees.ts` | `splitInstallments`, `createFeeAssignment`, `getStudentAccount`, `balancesByStudent`, `overdueReport`, `hasOverdueFees`, `recordPayment`, `reversePayment`, `upsertProgrammeFee`, `assignFee`, `feesOverview`, `applyPriceToStudents` / `applyPriceInTx` |
| `server/students.ts` `createStudent` | Enrolment: charges the programme price for that year in the same tx (if a price exists) |
| `app/(app)/staff/fees/page.tsx` | Fees page: who owes (D-053, D-062) |
| `app/(app)/staff/programmes/page.tsx` + `price-row.tsx` + `programme-actions.tsx`, `server/programmes.ts` | Programmes module: programme list, create / edit / delete-if-unused, prices per year (D-062, D-063) |
| `app/(app)/staff/students/[id]/page.tsx` + `actions.tsx` (`RecordPayment`, `PaymentForm`, `ReverseButton`, `FeeChange`) | Student Fees card |
| `app/(app)/student/page.tsx` | Student's own "My fees" card |
| `prisma/migrations/*constraints_views_triggers*` | `installment_status()`, append-only triggers, CHECKs |

## 4. Rules
- **Split:** whole pence, leftover penny on the last part. Due dates: year start + ⌊12·i/n⌋ months. £9,250 / 3 → 3,083.33 + 3,083.33 + 3,083.34.
- **Charging:** at enrolment automatically. Later via Fees page **Apply** or student page **Fee for this student**.
- **Re-pricing** (`assignFee`): deletes that year's installments + assignment, rebuilds from the current price with the given discount. Payments untouched. **Refused if any installment is cancelled** (409 `SCHEDULE_CUT`, D-053) so a withdrawal cut can't be undone.
- **Payment:** amount > 0 (commas, spaces, £ stripped first, D-056); never more than the balance (409 `OVERPAYMENT`, D-072; button disabled when nothing is owed). Check + insert run in one transaction that first locks the student row (`FOR UPDATE`, D-076), so two payments at the same moment can't both pass; date real (D-078) and ≤ today, reference 3–64 chars + unique (409 DUPLICATE). No overpayment (D-072). Credit (negative balance) only arises when the fee drops after payment (later discount, lower price applied, withdrawal cut).
- **Reversal:** linked to the payment, reason required, once per payment.
- **Balance** = Σ non-cancelled installments − Σ PAYMENT + Σ REVERSAL.
- **Overdue** (D-001, D-020): payments (received ≤ as_of) fill installments oldest-due-first; an installment is overdue if due_date < as_of and not fully covered, **unless the student is Deferred** (D-154): then it is **on hold** (still owed, balance unchanged, `isOnHold` + `totals.onHold` from `getStudentAccount`), not overdue, so it's out of the overdue report, aging, the results-publish warning and AI tools. Uses the current status: back to Enrolled → overdue again from the original due dates (no reschedule). as_of = today in `APP_TIMEZONE` (D-024). Aging buckets 0–30 / 31–60 / 60+ by worst days.
- **Withdrawn:** future installments cancelled, past ones still owed (D-022). Deferred: not charged next year until return.

## 5. Fees page (`/staff/fees`, D-053) and Programmes page (`/staff/programmes`, D-062)
_Since D-062 the price list (item 3) lives on **Programmes**; Fees keeps items 1–2 with tiles: Overdue now · Students behind · Prices for current year (N to fix → Programmes)._
Order = what staff do most:
1. **Tiles:** Overdue now (£, n students) · Prices set for the selected year (x of y) · Needs attention (programmes with no price / missing / outdated).
2. **Students behind on payments:** worst first; "Open to take payment →" → `/staff/students/[id]#fees`.
3. **Programme prices**, one year at a time (chips, `?year=`, current = latest year started):
   - price in words: "£9,250.00 for 2026/27 · paid in 3 installments of about £3,083.33", or "No price set" (amber).
   - who it reaches (`feesOverview`):
     - **charged** = assignments from this price that still match it (same base and installment count)
     - **old price** = assignments from this price that no longer match (price edited after)
     - **no fee yet** = ENROLLED students with programme + `academicYearId` = this year and no assignment for this year
   - **Apply to N students** (confirm step) → `POST /api/fees/programme/[id]/apply`: one tx; charges "no fee yet", re-prices "old price" keeping each student's discount; skips cut plans and discount > price; returns `{charged, updated, skipped}`; audit row each. Re-running = no-op. "Up to date" (`feeMatchesPrice`, D-077) = same base amount + the installment count the price would make for that fee's net, so a 100% discount (0 installments) isn't counted as outdated or rebuilt on every Apply.
   - **Change / Set price** (dialog, D-060): amount + installments (1–12) with live plan preview ("What a student will pay"). Save = upsert only; message says to press Apply for existing students.

## 6. Student Fees card (`/staff/students/[id]#fees`, D-053)
1. **Headline:** "Owes £X" / "Paid in full" / "In credit £X"; red "£Y of this is overdue (N days late)" or "Next payment: £Z due …"; small "Charged · received".
2. **Record a payment** button (top right) → dialog (D-061): amount, date (default today, max today), reference, method.
3. **Payment plan:** per year, "price minus discount (reason)"; rows "1 of 3", due, amount, still to pay, status (Paid / Overdue N days / On hold (deferred) / Not due yet / Cancelled). Deferred with past-due unpaid: Overdue tile £0 + "£X on hold (deferred)", headline explains it counts as overdue again on return (D-154).
4. **Payments received:** ledger with Reverse button; note that payments are never edited.
5. **Fee for this student** (`<details>`): auto-opens if not charged for the current year or the programme price changed. Year (only years with a price), discount + reason (prefilled from current), summary "price − discount = net, in N installments · currently charged …", button "Charge £X" or "Update fee". Cut plans show a note instead of a button.

## 6b. Student portal (`/student` fees card, `/student/fees`, D-109)
- Same `getStudentAccount` as staff → same balance/overdue numbers. Read-only: no payment, no re-pricing.
- `/student/fees`: totals (Charged = Σ non-cancelled installments, Paid = payments − reversals, Still to pay / In credit, Overdue) · every year's plan (Paid / Overdue N days / On hold (deferred) / Next = first unpaid not on hold / Not due yet / Cancelled); deferred student sees an amber "on hold, not overdue" note (D-154) · payments with reversals as negative "Correction". Staff names (recorded by) not shown.

## 7. Verified
- 2026-12-05: apply on live data inside a rolled-back tx: MBA 2026/27, 3 students £12,000/10 → £15,500/3, second run no-op, rollback restored. Screens checked on :3000.

## 7b. FAQ (answered 2026-12-05, from the code)
- **Student pays the whole year at once** (e.g. £9,250 against 3 × £3,083.33): record ONE payment of the full amount. Payments aren't tied to an installment; `installment_status()` fills installments oldest-due-first from the student's total paid, so all show **Paid**, headline "Paid in full", nothing overdue. Paying more than owed → negative balance = **"In credit £X"** (used against next year's fee). Future installments covered early simply never become overdue. No early-payment discount exists.
- **10 installments, none paid:** nothing happens before a due date ("Not due yet"). From the **day after** each due date that installment is **Overdue N days**; every later missed one adds to the overdue amount. Effects: student page red "£Y of this is overdue (N days late)" + "Overdue fees" badge; listed in Fees → "Students behind on payments" (worst first) and Today aging buckets 0–30 / 31–60 / 60+; student sees it in "My fees". **Publishing results** to that student is stopped with a warning (409 `OVERDUE_FEES`): staff withhold (reason "Fees outstanding") or confirm to publish anyway (guard, not automation, D-021). A late payment clears the oldest overdue installment first. **Not built:** late fees/interest, automatic reminders, automatic block on submissions or sign-in.
- **Plan ends (all 5 due dates passed) and money is still owed:** nothing is added or extended. Every unpaid installment simply stays **Overdue**, days keep counting, the student stays on "Students behind" and the results-publish warning stays. No new installments, no rollover into next year's plan (next year, if charged, is a separate fee on top). Paying any amount later clears the oldest overdue first. **Not built:** extending / rescheduling the remaining balance into new dates (re-pricing rebuilds from the year start, so it doesn't help).
- **10 installments, pay them all at once:** yes, one payment for the full amount (or any amount, e.g. 4 installments' worth). No cap on a payment; extra beyond the balance becomes credit.
- **Part payment (e.g. 1,500 of a 2,000 installment) — can the student enrol / stay enrolled?** Yes. Fees never gate enrolment: the student is enrolled first and charged at enrolment; status, assessment submission and sign-in don't check fees (verified 2026-12-06: only `server/results.ts` reads `hasOverdueFees`, as a publish warning). The 1,500 sits on installment 1 → "Still to pay 500", not overdue until its due date passes, then "500 overdue". Next payment fills the 500 first, then installment 2. Currency is per deployment: `APP_CURRENCY` (default GBP; BDT for taka).
- **Full discount, then a payment recorded anyway (D-070):** the discount makes the fee £0 (no installments; page says "Nothing to pay for YEAR"). Since D-072 no payment can be recorded at all (button disabled, server 409). Fix a mistaken one with **Reverse** on that payment (keeps history). Rudyard Booth (SMS-2026-0010) has such a £15,000 payment recorded before the guard existed.
- **All fees paid, so why can they still pay, and where does the extra go?** One student = one programme, but fees are charged **per academic year** (a 3-year BSc gets a new fee each year). Extra money is never lost: it becomes **credit** (negative balance, "In credit £X"). Payments aren't tied to a year or installment: `installment_status()` subtracts the student's total net paid from all their installments oldest-due-first, so credit **automatically pays the next fee charged** (next year, re-price, Apply). Since D-072 a payment can't exceed what's owed, so extra money can no longer be recorded; credit only comes from a later discount/price cut. **Not built:** a "refund" entry type (money paid back out). Today staff use **Reverse** with a reason like "refunded to student" (it removes the amount and keeps history; seed's James has "refund pending"). Hard block chosen by the user (D-072): money that arrives with nothing owed is handled outside the system (returned to the payer).

## 8. Known gaps
- Apply only covers ENROLLED students; Deferred return needs a manual charge.
- "No fee yet" uses the student's current `academicYearId`; continuing students' later years are charged per year by staff.
- No refund entry type (Reverse is used instead). No late fee / interest, no automatic reminders, no reschedule of an unfinished plan (see 7b).
- Re-pricing replaces installments (no history of old plan except audit before/after).

## Change log
| Date | Change |
|---|---|
| 2026-12-06 | D-078 payment date must be a real calendar date (was a likely 500 on `2025-13-45`). |
| 2026-12-06 | D-076 payment check + insert in one locked tx (race fix). D-077 `feeMatchesPrice`: full-discount fees no longer "outdated" forever. Tests 50/50. |
| 2026-12-05 | Doc created. D-053 Fees UX reorganisation, apply-price, SCHEDULE_CUT guard, shared plan maths. |
| 2026-12-06 | D-072 payment capped at what is owed (supersedes D-070 confirm). |
| 2026-12-06 | D-070 overpayment guard + "nothing to pay" plan message. |
| 2026-12-05 | D-061 payment dialog; D-062 prices moved to the Programmes page. |
| 2026-12-05 | D-056: amounts with thousands commas accepted; comma amount no longer crashes (500). |
