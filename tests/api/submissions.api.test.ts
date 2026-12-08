import { before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { type Client, fakePdf, fileForm, pdfBytes, type Json } from "./client";
import { enrol, makeFixture, type Fixture } from "./fixture";

// Brief 3, Assessment Submission: PDF/DOCX upload, one submission with versions, late flagged (D-149).

describe("submissions", () => {
  let fx: Fixture;
  let s: Awaited<ReturnType<typeof enrol>>;
  const upload = (who: Client, assessmentId: string, bytes: Buffer, name: string, type?: string) =>
    who.req("POST", `/api/assessments/${assessmentId}/submissions`, undefined, { form: fileForm(bytes, name, type) });
  before(async () => {
    fx = await makeFixture();
    s = await enrol(fx, "Upload Student");
  });

  test("staff create assessments: deadline required, cut-off can't be before it", async () => {
    const bad = await fx.staff.post("/api/assessments", { moduleId: fx.moduleId, title: "No deadline" });
    assert.equal(bad.status, 400);
    const order = await fx.staff.post("/api/assessments", {
      moduleId: fx.moduleId, title: "Bad cut-off", deadline: "2030-01-10T17:00:00Z", closesAt: "2030-01-09T17:00:00Z",
    });
    assert.equal(order.status, 400);
    assert.ok(order.body.error.fields.closesAt);
  });

  test("a PDF before the deadline → 201, on time; a new file → version 2 of the same submission", async () => {
    const one = await upload(s.client, fx.openAssessmentId, pdfBytes("v1"), "essay.pdf");
    assert.equal(one.status, 201, JSON.stringify(one.body));
    assert.equal(one.body.late, false);
    assert.equal(one.body.version.versionNumber, 1);
    const two = await upload(s.client, fx.openAssessmentId, pdfBytes("v2"), "essay-final.pdf");
    assert.equal(two.status, 201);
    assert.equal(two.body.version.versionNumber, 2);
    assert.equal(two.body.submission.id, one.body.submission.id, "one submission per student per assessment");
  });

  test("the identical file again → 409 DUPLICATE", async () => {
    const r = await upload(s.client, fx.openAssessmentId, pdfBytes("v2"), "same-again.pdf");
    assert.equal(r.status, 409);
    assert.equal(r.body.error.code, "DUPLICATE");
  });

  test("a text file renamed .pdf → 400 FILE_TYPE (checked by content, not name)", async () => {
    const r = await upload(s.client, fx.openAssessmentId, fakePdf(), "essay.pdf");
    assert.equal(r.status, 400);
    assert.equal(r.body.error.code, "FILE_TYPE");
  });

  test("after the deadline: first upload is accepted and flagged late; a late replacement → 409 LATE_RESUBMISSION", async () => {
    const late = await upload(s.client, fx.pastAssessmentId, pdfBytes("late"), "late.pdf");
    assert.equal(late.status, 201, JSON.stringify(late.body));
    assert.equal(late.body.late, true);
    const again = await upload(s.client, fx.pastAssessmentId, pdfBytes("late-2"), "late-2.pdf");
    assert.equal(again.status, 409);
    assert.equal(again.body.error.code, "LATE_RESUBMISSION");
  });

  test("staff gradebook shows the versions and the late flag", async () => {
    const r = await fx.staff.get(`/api/assessments/${fx.pastAssessmentId}/gradebook`);
    assert.equal(r.status, 200);
    const row = r.body.rows.find((x: Json) => x.student.id === s.id);
    assert.equal(row.submission.late, true);
    assert.equal(row.submission.versions, 1);
  });

  test("a deferred student can't submit → 403 NOT_ENROLLED", async () => {
    const d = await enrol(fx, "Deferred Student");
    assert.equal((await fx.staff.post(`/api/students/${d.id}/status`, { status: "DEFERRED", reason: "Medical" })).status, 200);
    const r = await upload(d.client, fx.openAssessmentId, pdfBytes("deferred"), "x.pdf");
    assert.equal(r.status, 403);
    assert.equal(r.body.error.code, "NOT_ENROLLED");
  });

  test("staff can't upload as a student → 403; a missing file → 400", async () => {
    assert.equal((await upload(fx.staff, fx.openAssessmentId, pdfBytes("staff"), "x.pdf")).status, 403);
    const empty = await s.client.req("POST", `/api/assessments/${fx.openAssessmentId}/submissions`, undefined, { form: new FormData() });
    assert.equal(empty.status, 400);
  });
});
