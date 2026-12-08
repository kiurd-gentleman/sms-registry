import assert from "node:assert/strict";
import { Client, DEMO, requireServer, uid, type Json } from "./client";

/*
 * Fresh, isolated test data built THROUGH THE API (D-149): its own programme, module, price and assessments, and a new
 * student enrolled into it, so the tests never depend on or disturb the seeded demo records. Codes are random.
 */
export type Fixture = Awaited<ReturnType<typeof makeFixture>>;

export async function makeFixture() {
  await requireServer();
  const staff = await new Client("staff").login(DEMO.staff.email, DEMO.staff.password);
  const tag = uid();

  const overview = await staff.get("/api/fees/programme");
  assert.equal(overview.status, 200);
  const today = new Date().toISOString().slice(0, 10);
  const year = overview.body.years.find((y: Json) => y.year.startDate <= today)?.year ?? overview.body.years[0].year;

  const programme = await staff.post("/api/programmes", { code: `T-${tag}`, name: `API Test Programme ${tag}`, durationYears: 3 });
  assert.equal(programme.status, 201, JSON.stringify(programme.body));
  const programmeId: string = programme.body.id;

  const mod = await staff.post(`/api/programmes/${programmeId}/modules`, { code: `TM-${tag}`, title: `API Test Module ${tag}` });
  assert.equal(mod.status, 201, JSON.stringify(mod.body));
  const moduleId: string = mod.body.id;

  // £3,000 in 3 installments from the start of the year: the first is already due, so the new student is overdue.
  const price = await staff.put("/api/fees/programme", { programmeId, academicYearId: year.id, amount: "3000.00", installmentCount: 3 });
  assert.equal(price.status, 200, JSON.stringify(price.body));

  const day = 864e5;
  const iso = (ms: number) => new Date(Date.now() + ms).toISOString();
  const open = await staff.post("/api/assessments", { moduleId, title: `Open essay ${tag}`, deadline: iso(7 * day) });
  assert.equal(open.status, 201, JSON.stringify(open.body));
  const past = await staff.post("/api/assessments", { moduleId, title: `Past essay ${tag}`, deadline: iso(-1 * day) });
  assert.equal(past.status, 201, JSON.stringify(past.body));

  return { staff, tag, year, programmeId, moduleId, openAssessmentId: open.body.id as string, pastAssessmentId: past.body.id as string };
}

/** Enrol a new student into the fixture's programme; returns the API reply plus a signed-in client for them. */
export async function enrol(fx: Fixture, name = "Test Student", extra: Record<string, unknown> = {}) {
  const email = `api.${fx.tag.toLowerCase()}.${Math.random().toString(36).slice(2, 7)}@student.example.edu`;
  const r = await fx.staff.post("/api/students", {
    fullName: name, email, dateOfBirth: "2004-05-01", programmeId: fx.programmeId, academicYearId: fx.year.id, ...extra,
  });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  const student = await new Client("student").login(email, r.body.initialPassword);
  return { id: r.body.student.id as string, number: r.body.student.studentNumber as string, email, client: student, reply: r.body };
}
