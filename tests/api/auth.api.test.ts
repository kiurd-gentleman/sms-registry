import { before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { Client, DEMO, requireServer } from "./client";
import { enrol, makeFixture, type Fixture } from "./fixture";

// Sign-in, sessions and who may call what (D-045, D-046, D-052). Real HTTP against the running app (D-149).

describe("sign-in", () => {
  before(requireServer);

  test("right password → 200 and an httpOnly session cookie; /api/session says who", async () => {
    const c = new Client();
    const r = await c.post("/api/auth/login", DEMO.staff);
    assert.equal(r.status, 200);
    const cookie = r.headers.get("set-cookie") ?? "";
    assert.match(cookie, /sms_session=/);
    assert.match(cookie, /HttpOnly/i);
    assert.match(cookie, /SameSite=lax/i);
    const me = await c.get("/api/session");
    assert.equal(me.status, 200);
    assert.equal(me.body.role, "staff");
    assert.ok(!JSON.stringify(me.body).includes("passwordHash"), "password hash never leaves the server");
  });

  test("wrong password and unknown email get the same 401 message", async () => {
    const a = await new Client().post("/api/auth/login", { email: DEMO.staff.email, password: "wrong-password" });
    const b = await new Client().post("/api/auth/login", { email: `nobody.${Date.now()}@example.edu`, password: "wrong-password" });
    assert.equal(a.status, 401);
    assert.equal(b.status, 401);
    assert.equal(a.body.error.message, b.body.error.message, "no hint about which emails exist");
  });

  test("5 failures lock that email for 15 minutes → 429", async () => {
    const email = `lockout.${Date.now()}@example.edu`;
    for (let i = 0; i < 5; i++) assert.equal((await new Client().post("/api/auth/login", { email, password: "nope" })).status, 401);
    const locked = await new Client().post("/api/auth/login", { email, password: "nope" });
    assert.equal(locked.status, 429);
    assert.equal(locked.body.error.code, "LOCKED");
  });

  test("malformed JSON → 400 BAD_JSON, not a crash", async () => {
    const r = await new Client().req("POST", "/api/auth/login", "{not json");
    assert.equal(r.status, 400);
    assert.equal(r.body.error.code, "BAD_JSON");
  });

  test("a forged cookie is ignored (treated as signed out)", async () => {
    const r = await new Client().req("GET", "/api/students", undefined, { headers: { cookie: "sms_session=eyJzdWIiOiJ4Iiwicm9sZSI6InN0YWZmIn0.forged" } });
    assert.equal(r.status, 401);
  });

  test("sign-out ends the session", async () => {
    const c = await new Client().login(DEMO.staff.email, DEMO.staff.password);
    assert.equal((await c.post("/api/auth/logout")).status, 200);
    assert.equal((await c.get("/api/students")).status, 401);
  });
});

describe("who may call what", () => {
  let fx: Fixture;
  let a: Awaited<ReturnType<typeof enrol>>;
  let b: Awaited<ReturnType<typeof enrol>>;
  before(async () => {
    fx = await makeFixture();
    a = await enrol(fx, "Access Student A");
    b = await enrol(fx, "Access Student B");
  });

  test("signed out → 401 on staff and student routes", async () => {
    const anon = new Client();
    for (const p of ["/api/students", "/api/dashboard", "/api/fees/overdue", "/api/me/marksheet", "/api/me/assessments"]) {
      const r = await anon.get(p);
      assert.equal(r.status, 401, p);
      assert.equal(r.body.error.code, "UNAUTHENTICATED", p);
    }
  });

  test("a student on a staff route → 403", async () => {
    for (const p of ["/api/students", "/api/dashboard", "/api/fees/overdue"]) assert.equal((await a.client.get(p)).status, 403, p);
    const pay = await a.client.post(`/api/students/${a.id}/payments`, { amount: "1.00", receivedOn: "2026-01-01", reference: "SELF-PAY" });
    assert.equal(pay.status, 403, "a student can't record their own payment");
  });

  test("a student can read their own account, never someone else's (403)", async () => {
    assert.equal((await a.client.get(`/api/students/${a.id}/account`)).status, 200);
    const other = await a.client.get(`/api/students/${b.id}/account`);
    assert.equal(other.status, 403);
    assert.equal(other.body.error.code, "FORBIDDEN");
  });

  test("staff on a student-only route → 403", async () => {
    assert.equal((await fx.staff.get("/api/me/marksheet")).status, 403);
  });
});
