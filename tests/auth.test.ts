import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { hashPassword, temporaryPassword, verifyPassword } from "@/lib/password";
import { createToken, readToken } from "@/lib/token";

describe("passwords (scrypt)", () => {
  test("a correct password verifies, a wrong one doesn't", async () => {
    const h = await hashPassword("correct horse");
    assert.equal(await verifyPassword("correct horse", h), true);
    assert.equal(await verifyPassword("correct horsE", h), false);
  });

  test("the same password gets a different hash each time (salted)", async () => {
    assert.notEqual(await hashPassword("same"), await hashPassword("same"));
  });

  test("no hash or a malformed hash never verifies", async () => {
    assert.equal(await verifyPassword("x", null), false);
    assert.equal(await verifyPassword("x", "plain-text"), false);
  });

  test("temporary passwords are readable and vary", () => {
    const a = temporaryPassword();
    assert.match(a, /^[a-z]+-\d{4}-[a-z]+$/);
    assert.ok(new Set(Array.from({ length: 20 }, temporaryPassword)).size > 15);
  });
});

describe("session token (signed cookie)", () => {
  const secret = "x".repeat(40);
  const later = Date.now() + 60_000;

  test("round-trips a valid token", () => {
    const t = createToken({ sub: "u1", role: "staff", exp: later }, secret);
    assert.deepEqual(readToken(t, secret), { sub: "u1", role: "staff", exp: later });
  });

  test("a student can't turn their cookie into a staff one", () => {
    const t = createToken({ sub: "s1", role: "student", exp: later }, secret);
    const [, sig] = t.split(".");
    const forged = `${Buffer.from(JSON.stringify({ sub: "s1", role: "staff", exp: later })).toString("base64url")}.${sig}`;
    assert.equal(readToken(forged, secret), null);
  });

  test("a token signed with another secret is rejected", () => {
    assert.equal(readToken(createToken({ sub: "u1", role: "staff", exp: later }, "y".repeat(40)), secret), null);
  });

  test("an expired token is rejected", () => {
    const t = createToken({ sub: "u1", role: "staff", exp: Date.now() - 1 }, secret);
    assert.equal(readToken(t, secret), null);
  });

  test("garbage is rejected without throwing", () => {
    for (const g of [undefined, "", "abc", "a.b", "....", "%%%.%%%"]) assert.equal(readToken(g, secret), null);
  });
});
