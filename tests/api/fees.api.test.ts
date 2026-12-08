import { before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { type Json, today, uid } from "./client";
import { enrol, makeFixture, type Fixture } from "./fixture";

// Brief 2, Fees & Payments: fee from the programme, payments, live balance, overdue (D-149).

const money = (v: unknown) => Number(v);

describe("fees and payments", () => {
  let fx: Fixture;
  let s: Awaited<ReturnType<typeof enrol>>;
  before(async () => {
    fx = await makeFixture();
    s = await enrol(fx, "Fees Student");
  });

  test("the fee is the programme price, split into installments; the first is already overdue", async () => {
    const r = await fx.staff.get(`/api/students/${s.id}/account`);
    assert.equal(r.status, 200);
    assert.equal(money(r.body.totals.due), 3000);
    assert.equal(money(r.body.totals.balance), 3000);
    const installments = r.body.schedule.flatMap((y: Json) => y.installments);
    assert.equal(installments.length, 3);
    assert.equal(installments.reduce((n: number, i: Json) => n + money(i.amount), 0), 3000, "installments add up to the fee exactly");
    assert.ok(money(r.body.totals.overdue) > 0, "first installment is past due");
  });

  test("a payment lowers the balance at once, to the penny", async () => {
    const pay = await fx.staff.post(`/api/students/${s.id}/payments`, { amount: "1000.50", receivedOn: today(), reference: `API-${uid()}`, method: "CARD" });
    assert.equal(pay.status, 201, JSON.stringify(pay.body));
    const acc = await fx.staff.get(`/api/students/${s.id}/account`);
    assert.equal(acc.body.totals.balance, "1999.5");
  });

  test("paying more than is owed → 409 OVERPAYMENT, and nothing is recorded", async () => {
    const before = await fx.staff.get(`/api/students/${s.id}/account`);
    const r = await fx.staff.post(`/api/students/${s.id}/payments`, { amount: "99999.00", receivedOn: today(), reference: `API-${uid()}` });
    assert.equal(r.status, 409);
    assert.equal(r.body.error.code, "OVERPAYMENT");
    const after = await fx.staff.get(`/api/students/${s.id}/account`);
    assert.equal(after.body.payments.length, before.body.payments.length);
  });

  test("the same reference twice → 409 DUPLICATE", async () => {
    const ref = `API-${uid()}`;
    assert.equal((await fx.staff.post(`/api/students/${s.id}/payments`, { amount: "10.00", receivedOn: today(), reference: ref })).status, 201);
    const again = await fx.staff.post(`/api/students/${s.id}/payments`, { amount: "10.00", receivedOn: today(), reference: ref });
    assert.equal(again.status, 409);
    assert.equal(again.body.error.code, "DUPLICATE");
  });

  test("zero, negative, future-dated or unreferenced payments → 400", async () => {
    const bad = [
      { amount: "0", receivedOn: today(), reference: `API-${uid()}` },
      { amount: "-5", receivedOn: today(), reference: `API-${uid()}` },
      { amount: "5", receivedOn: "2999-01-01", reference: `API-${uid()}` },
      { amount: "5", receivedOn: today() },
    ];
    for (const b of bad) assert.equal((await fx.staff.post(`/api/students/${s.id}/payments`, b)).status, 400, JSON.stringify(b));
  });

  test("a reversal restores the balance; reversing twice → 409; the ledger keeps both entries", async () => {
    const pay = await fx.staff.post(`/api/students/${s.id}/payments`, { amount: "100.00", receivedOn: today(), reference: `API-${uid()}` });
    const mid = await fx.staff.get(`/api/students/${s.id}/account`);
    const rev = await fx.staff.post(`/api/payments/${pay.body.id}/reverse`, { reason: "Cheque bounced" });
    assert.equal(rev.status, 201, JSON.stringify(rev.body));
    const after = await fx.staff.get(`/api/students/${s.id}/account`);
    assert.equal(money(after.body.totals.balance), money(mid.body.totals.balance) + 100);
    const twice = await fx.staff.post(`/api/payments/${pay.body.id}/reverse`, { reason: "Again" });
    assert.equal(twice.status, 409);
    assert.ok(after.body.payments.some((p: Json) => p.type === "REVERSAL" && p.reversesPaymentId === pay.body.id), "append-only ledger");
  });

  // Uses only this run's own data: a local database may have been changed by hand since it was seeded.
  test("the overdue report lists a student with an unpaid past-due installment, in an age bucket; a paid-up student isn't listed", async () => {
    const paidUp = await enrol(fx, "Paid Up Student");
    assert.equal((await fx.staff.post(`/api/students/${paidUp.id}/payments`, { amount: "3000.00", receivedOn: today(), reference: `API-${uid()}` })).status, 201);
    // A fresh student: the one above has paid enough to clear the first installment (payments go oldest-first).
    const late = await enrol(fx, "Overdue Student");
    const r = await fx.staff.get("/api/fees/overdue");
    assert.equal(r.status, 200);
    const row = r.body.students.find((x: Json) => x.student_id === late.id);
    assert.ok(row, "the overdue student is listed");
    assert.ok(Number(row.overdue) > 0 && row.worst > 0);
    assert.ok(["0–30 days", "31–60 days", "60+ days"].includes(row.bucket));
    assert.ok(!r.body.students.some((x: Json) => x.student_id === paidUp.id), "paid in full → not overdue");
  });

  // D-154: deferring pauses "overdue" (not the debt); returning to Enrolled brings it back.
  test("a Deferred student still owes the fee but isn't overdue; back to Enrolled → overdue again", async () => {
    const d = await enrol(fx, "Deferred Overdue Student");
    const account = async () => (await fx.staff.get(`/api/students/${d.id}/account`)).body.totals;
    const listed = async () => (await fx.staff.get("/api/fees/overdue")).body.students.some((x: Json) => x.student_id === d.id);
    assert.ok(money((await account()).overdue) > 0 && (await listed()), "enrolled: first installment overdue");

    assert.equal((await fx.staff.post(`/api/students/${d.id}/status`, { status: "DEFERRED", reason: "Medical leave" })).status, 200);
    const paused = await account();
    assert.equal(money(paused.overdue), 0, "deferred: nothing overdue");
    assert.equal(money(paused.balance), 3000, "deferred: still owes the whole fee");
    assert.equal(await listed(), false, "deferred: not in the overdue report");

    assert.equal((await fx.staff.post(`/api/students/${d.id}/status`, { status: "ENROLLED", reason: "Back from leave" })).status, 200);
    assert.ok(money((await account()).overdue) > 0 && (await listed()), "back to Enrolled: overdue again");
  });
});
