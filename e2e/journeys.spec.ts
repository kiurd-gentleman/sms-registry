import { test } from "@playwright/test";
import { DEMO, today, uid } from "../tests/api/client";
import { enrol, makeFixture, type Fixture } from "../tests/api/fixture";
import { expect, pdf, signInAs, signInWithForm } from "./helpers";

/*
 * The five journeys a registry team and its students actually do (D-149), in a real browser against the running app.
 * Data comes from the API fixture (own programme, module, price, assessments); the journey itself is done in the UI.
 */
let fx: Fixture;
test.beforeAll(async () => {
  fx = await makeFixture();
});

test("1. staff sign in and enrol a student; the new Student ID appears in the list", async ({ page }) => {
  await signInWithForm(page, DEMO.staff.email, DEMO.staff.password);
  await expect(page).toHaveURL(/\/staff/);

  await page.goto("/staff/students");
  await page.getByRole("button", { name: "Enrol a student" }).first().click();
  // The list's own Programme filter is on the page too: work inside the dialog.
  const dialog = page.getByRole("dialog", { name: "Enrol a student" });
  const name = `E2E Enrol ${fx.tag}`;
  await dialog.locator('input[name="fullName"]').fill(name);
  await dialog.locator('input[name="email"]').fill(`e2e.${fx.tag.toLowerCase()}.${uid().toLowerCase()}@student.example.edu`);
  await dialog.locator('input[name="dateOfBirth"]').fill("2004-03-14");
  await dialog.locator('select[name="programmeId"]').selectOption(fx.programmeId);
  await dialog.locator('select[name="academicYearId"]').selectOption(String(fx.year.id));
  await dialog.getByRole("button", { name: "Enrol student" }).click();

  const enrolled = dialog.getByText(/Enrolled as SMS-\d{4}-\d{4,}/);
  await expect(enrolled).toBeVisible();
  const number = (await enrolled.textContent())!.match(/SMS-\d{4}-\d{4,}/)![0];

  await page.goto(`/staff/students?q=${number}`);
  await expect(page.getByText(name).first()).toBeVisible();
});

test("2. staff record a payment; the balance and the overdue amount update", async ({ page, context, baseURL }) => {
  const s = await enrol(fx, `E2E Payer ${fx.tag}`);
  await signInAs(context, baseURL!, fx.staff);
  await page.goto(`/staff/students/${s.id}`);
  await expect(page.getByText("Owes £3,000.00")).toBeVisible();

  await page.getByRole("button", { name: "Record a payment" }).click();
  await page.locator('input[name="amount"]').fill("3000.00");
  await page.locator('input[name="reference"]').fill(`E2E-${uid()}`);
  const date = page.locator('input[name="receivedOn"]');
  if (await date.count()) await date.fill(today());
  await page.locator('input[name="reference"]').press("Enter");

  // Exact: the closing payment dialog briefly also says "From …. Paid in full." (two matches → flaky strict-mode failure).
  await expect(page.getByText("Paid in full", { exact: true })).toBeVisible();
  await expect(page.getByText("Overdue fees")).toHaveCount(0);
});

test("3. a student hands in a PDF on time and one late; staff see both, the late one flagged", async ({ browser, baseURL }) => {
  const s = await enrol(fx, `E2E Uploader ${fx.tag}`);
  const studentCtx = await browser.newContext();
  await signInAs(studentCtx, baseURL!, s.client);
  const sp = await studentCtx.newPage();

  await sp.goto(`/student/assessments/${fx.openAssessmentId}`);
  await sp.locator('input[name="file"]').setInputFiles(pdf("on-time"));
  await sp.getByRole("button", { name: "Upload" }).click();
  await expect(sp.getByText(/on-time\.pdf/).first()).toBeVisible();

  await sp.goto(`/student/assessments/${fx.pastAssessmentId}`);
  await sp.locator('input[name="file"]').setInputFiles(pdf("late-work"));
  await sp.getByRole("button", { name: "Submit late" }).click();
  await expect(sp.getByText(/late-work\.pdf/).first()).toBeVisible();
  await studentCtx.close();

  const staffCtx = await browser.newContext();
  await signInAs(staffCtx, baseURL!, fx.staff);
  const tp = await staffCtx.newPage();
  await tp.goto(`/staff/assessments/${fx.pastAssessmentId}`);
  const row = tp.getByRole("row").filter({ hasText: `E2E Uploader ${fx.tag}` });
  await expect(row).toBeVisible();
  // The table repeats the badge for narrow screens; check the one actually shown.
  await expect(row.getByText(/late/i).filter({ visible: true }).first()).toBeVisible();
  await staffCtx.close();
});

test("4. staff grade and publish; the student sees the mark and band only after publishing", async ({ browser, baseURL }) => {
  const s = await enrol(fx, `E2E Graded ${fx.tag}`);
  const staffCtx = await browser.newContext();
  await signInAs(staffCtx, baseURL!, fx.staff);
  const tp = await staffCtx.newPage();

  await tp.goto(`/staff/assessments/${fx.openAssessmentId}`);
  const row = tp.getByRole("row").filter({ hasText: `E2E Graded ${fx.tag}` });
  await row.getByLabel("Mark").fill("72");
  const saved = tp.waitForResponse((r) => r.url().endsWith("/api/grades") && r.request().method() === "PUT" && r.status() === 200);
  await row.getByRole("button", { name: "Save" }).click();
  await saved;
  await expect(row.getByText("Saved")).toBeVisible();

  const studentCtx = await browser.newContext();
  await signInAs(studentCtx, baseURL!, s.client);
  const sp = await studentCtx.newPage();
  await sp.goto("/student/results");
  await expect(sp.getByText("72")).toHaveCount(0); // a draft is never visible

  await tp.goto(`/staff/students/${s.id}`);
  await tp.getByRole("button", { name: "Publish results" }).click();
  // The student has overdue fees: staff are warned and must confirm. Wait for the server to confirm the publish
  // before looking at the student's view (without this the check can race the request).
  const published = tp.waitForResponse((r) => r.url().endsWith(`/api/students/${s.id}/results`) && r.request().method() === "POST" && r.status() === 200);
  await tp.getByRole("button", { name: "Publish anyway" }).click();
  await published;

  await sp.reload();
  await expect(sp.getByText("Distinction").first()).toBeVisible();
  await expect(sp.getByText("72").first()).toBeVisible();
  await staffCtx.close();
  await studentCtx.close();
});

test("5. a student can't open staff pages, and signed-out visitors are sent to sign in", async ({ browser, baseURL }) => {
  const s = await enrol(fx, `E2E Curious ${fx.tag}`);
  const ctx = await browser.newContext();
  await signInAs(ctx, baseURL!, s.client);
  const p = await ctx.newPage();
  await p.goto("/staff/students");
  await expect(p).toHaveURL(/\/student(\/|$|\?)/);
  await ctx.close();

  const anon = await browser.newContext();
  const a = await anon.newPage();
  await a.goto("/staff/fees");
  await expect(a).toHaveURL(/\/login/);
  await anon.close();
});
