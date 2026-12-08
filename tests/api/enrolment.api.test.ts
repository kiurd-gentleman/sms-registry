import { before, describe, test } from "node:test";
import assert from "node:assert/strict";
import type { Json } from "./client";
import { enrol, makeFixture, type Fixture } from "./fixture";

// Brief 1, Student Enrolment: create, auto Student ID, statuses, search/filter (D-149).

describe("enrolment", () => {
  let fx: Fixture;
  before(async () => {
    fx = await makeFixture();
  });

  test("enrolling returns 201, an SMS-YYYY-NNNN id, a one-time password, and the programme's fee", async () => {
    const s = await enrol(fx, "Amina Test");
    assert.match(s.number, /^SMS-\d{4}-\d{4,}$/);
    assert.equal(s.reply.feeAssigned, true, "fee copied from the programme price");
    assert.ok(s.reply.initialPassword.length >= 8);
    assert.ok(!JSON.stringify(s.reply.student).includes("passwordHash"));
  });

  test("two enrolments get different, increasing ids", async () => {
    const a = await enrol(fx, "Seq One");
    const b = await enrol(fx, "Seq Two");
    const n = (x: string) => Number(x.split("-")[2]);
    assert.notEqual(a.number, b.number);
    assert.ok(n(b.number) > n(a.number));
  });

  test("the same email again, in different capitals → 409 DUPLICATE", async () => {
    const s = await enrol(fx, "Dup Original");
    const r = await fx.staff.post("/api/students", {
      fullName: "Dup Copy", email: s.email.toUpperCase(), dateOfBirth: "2004-05-01", programmeId: fx.programmeId, academicYearId: fx.year.id,
    });
    assert.equal(r.status, 409);
    assert.equal(r.body.error.code, "DUPLICATE");
  });

  test("missing or impossible fields → 400 VALIDATION naming each field", async () => {
    const r = await fx.staff.post("/api/students", { email: "not-an-email", dateOfBirth: "2025-01-01", programmeId: fx.programmeId, academicYearId: fx.year.id });
    assert.equal(r.status, 400);
    assert.equal(r.body.error.code, "VALIDATION");
    for (const f of ["fullName", "email", "dateOfBirth"]) assert.ok(r.body.error.fields[f], `field ${f} explained`);
  });

  test("a new student can't start Withdrawn or Completed", async () => {
    const r = await fx.staff.post("/api/students", {
      fullName: "Bad Start", email: `bad.${Date.now()}@student.example.edu`, dateOfBirth: "2004-05-01", programmeId: fx.programmeId, academicYearId: fx.year.id, status: "WITHDRAWN",
    });
    assert.equal(r.status, 400);
  });

  test("status rules: defer needs a reason; Withdrawn is final (400 INVALID_TRANSITION)", async () => {
    const s = await enrol(fx, "Status Walk");
    const noReason = await fx.staff.post(`/api/students/${s.id}/status`, { status: "DEFERRED" });
    assert.equal(noReason.status, 400);
    assert.ok(noReason.body.error.fields.reason);
    assert.equal((await fx.staff.post(`/api/students/${s.id}/status`, { status: "WITHDRAWN", reason: "Left the course" })).status, 200);
    const back = await fx.staff.post(`/api/students/${s.id}/status`, { status: "ENROLLED" });
    assert.equal(back.status, 400);
    assert.equal(back.body.error.code, "INVALID_TRANSITION");
  });

  test("search by name, by id, and filter by programme and status", async () => {
    const s = await enrol(fx, `Findable ${fx.tag}`);
    const byName = await fx.staff.get(`/api/students?q=${encodeURIComponent(`findable ${fx.tag}`)}`);
    assert.ok(byName.body.some((x: Json) => x.id === s.id), "case-insensitive name search");
    const byId = await fx.staff.get(`/api/students?q=${s.number}`);
    assert.deepEqual(byId.body.map((x: Json) => x.id), [s.id]);
    const filtered = await fx.staff.get(`/api/students?programmeId=${fx.programmeId}&status=ENROLLED`);
    assert.ok(filtered.body.length > 0 && filtered.body.every((x: Json) => x.programmeId === fx.programmeId && x.status === "ENROLLED"));
  });

  test("an unknown student → 404 NOT_FOUND", async () => {
    const r = await fx.staff.get("/api/students/00000000-0000-4000-8000-000000000000");
    assert.equal(r.status, 404);
    assert.equal(r.body.error.code, "NOT_FOUND");
  });
});
