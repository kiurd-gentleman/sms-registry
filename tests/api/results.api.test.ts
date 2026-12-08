import { before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { type Json, today, uid } from "./client";
import { enrol, makeFixture, type Fixture } from "./fixture";

// Brief 4, Marksheet & Results: grades 0–100, bands, publish/withhold, students see published only (D-149).

describe("grades and results", () => {
  let fx: Fixture;
  let s: Awaited<ReturnType<typeof enrol>>;
  const grade = (body: Record<string, unknown>) => fx.staff.put("/api/grades", { studentId: s.id, assessmentId: fx.openAssessmentId, outcome: "MARKED", ...body });
  before(async () => {
    fx = await makeFixture();
    s = await enrol(fx, "Results Student");
  });

  test("marks outside 0–100 or not whole → 400", async () => {
    for (const mark of [101, -1, 55.5]) assert.equal((await grade({ mark })).status, 400, String(mark));
  });

  test("a saved grade is a draft: the student's marksheet stays empty", async () => {
    const r = await grade({ mark: 72 });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    const sheet = await s.client.get("/api/me/marksheet");
    assert.equal(sheet.status, 200);
    assert.equal(sheet.body.length, 0, "drafts never reach the student");
  });

  test("two staff editing the same grade: the stale one → 409 STALE", async () => {
    const book = await fx.staff.get(`/api/assessments/${fx.openAssessmentId}/gradebook`);
    const g = book.body.rows.find((x: Json) => x.student.id === s.id).grade;
    assert.equal((await grade({ mark: 74, version: g.version })).status, 200);
    const stale = await grade({ mark: 70, version: g.version });
    assert.equal(stale.status, 409);
    assert.equal(stale.body.error.code, "STALE");
  });

  test("publishing to a student with overdue fees → 409 OVERDUE_FEES until staff confirm", async () => {
    const blocked = await fx.staff.post(`/api/students/${s.id}/results`, { action: "publish" });
    assert.equal(blocked.status, 409);
    assert.equal(blocked.body.error.code, "OVERDUE_FEES");
    const ok = await fx.staff.post(`/api/students/${s.id}/results`, { action: "publish", confirmOverdue: true });
    assert.equal(ok.status, 200, JSON.stringify(ok.body));
  });

  test("once published the student sees the mark and the band (74 → Distinction)", async () => {
    const sheet = await s.client.get("/api/me/marksheet");
    assert.equal(sheet.body.length, 1);
    assert.equal(sheet.body[0].mark, 74);
    assert.equal(sheet.body[0].classification, "Distinction");
  });

  test("changing a published grade needs a reason (400), and works with one", async () => {
    const book = await fx.staff.get(`/api/assessments/${fx.openAssessmentId}/gradebook`);
    const g = book.body.rows.find((x: Json) => x.student.id === s.id).grade;
    const noReason = await grade({ mark: 65, version: g.version });
    assert.equal(noReason.status, 400);
    assert.equal(noReason.body.error.code, "REASON_REQUIRED");
    assert.equal((await grade({ mark: 65, version: g.version, reason: "Second marking" })).status, 200);
    const sheet = await s.client.get("/api/me/marksheet");
    assert.equal(sheet.body[0].classification, "Merit", "65 → Merit");
  });

  test("withholding needs a reason; then the student sees 'withheld' and no mark", async () => {
    assert.equal((await fx.staff.post(`/api/students/${s.id}/results`, { action: "withhold" })).status, 400);
    const w = await fx.staff.post(`/api/students/${s.id}/results`, { action: "withhold", reason: "FEES_OUTSTANDING" });
    assert.equal(w.status, 200, JSON.stringify(w.body));
    const sheet = await s.client.get("/api/me/marksheet");
    assert.equal(sheet.body[0].result_status, "WITHHELD");
    assert.equal(sheet.body[0].mark, null, "a withheld mark is hidden");
  });

  test("band edges: 39 Fail, 40 Pass, 60 Merit, 70 Distinction; 'did not submit' is a Fail, not a 0", async () => {
    const t = await enrol(fx, "Bands Student");
    // Pay in full so publishing needs no overdue confirmation.
    assert.equal((await fx.staff.post(`/api/students/${t.id}/payments`, { amount: "3000.00", receivedOn: today(), reference: `API-${uid()}` })).status, 201);
    const cases: [number | null, string][] = [[39, "Fail"], [40, "Pass"], [60, "Merit"], [70, "Distinction"], [null, "Fail"]];
    for (const [mark, band] of cases) {
      const a = await fx.staff.post("/api/assessments", { moduleId: fx.moduleId, title: `Band ${mark ?? "NS"} ${uid()}`, deadline: new Date(Date.now() + 864e5).toISOString() });
      const body = mark === null ? { outcome: "NON_SUBMISSION" } : { outcome: "MARKED", mark };
      assert.equal((await fx.staff.put("/api/grades", { studentId: t.id, assessmentId: a.body.id, ...body })).status, 200, `expected ${band}`);
    }
    assert.equal((await fx.staff.post(`/api/students/${t.id}/results`, { action: "publish" })).status, 200, "no overdue → no confirmation needed");
    const sheet = (await t.client.get("/api/me/marksheet")).body as Json[];
    const got = Object.fromEntries(sheet.map((r) => [r.title.split(" ")[1], [r.mark, r.classification]]));
    assert.deepEqual(got["39"], [39, "Fail"]);
    assert.deepEqual(got["40"], [40, "Pass"]);
    assert.deepEqual(got["60"], [60, "Merit"]);
    assert.deepEqual(got["70"], [70, "Distinction"]);
    assert.deepEqual(got["NS"], [null, "Fail"]);
  });
});
