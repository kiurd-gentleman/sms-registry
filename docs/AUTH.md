# Auth: how sign-in works (full reference)
_Source of truth for login/session/guard logic. Update in the same turn as any auth change._
Decisions: D-043..D-052. Code root: `student-management-system/src/`.

## 1. Data: two tables, no `users` table (D-050)
| Table | Login fields | Notes |
|---|---|---|
| `staff_users` | `email` (unique), `password_hash` (nullable), `is_active` | Operator account. Also the "who did it" in `AuditLog`. No roles inside staff. |
| `students` | `email` (unique, lowercased by app; unique index on lower(email) backstop), `password_hash` (nullable) | Business record (fees, grades, files). Login is an add-on. |
- `password_hash = NULL` → that account cannot sign in.
- **One email = one person across both tables (D-052).** DB unique index is per table; the cross-table rule is enforced in `server/students.ts` `assertEmailNotStaff()`: enrolling or editing a student with an email a staff account has → 409 `DUPLICATE` (field `email`). Staff are seed-only, so no reverse check. Verified 2026-12-05: 0 overlapping emails.
- `passwordHash` is omitted globally in the Prisma client (`lib/db.ts`: `omit`), so it never leaks through an API response. Auth code selects it explicitly.

## 2. Files and what each does
| File | Role |
|---|---|
| `lib/password.ts` | `hashPassword`, `verifyPassword`, `dummyHash`, `temporaryPassword` |
| `lib/token.ts` | `createToken` / `readToken`: HMAC-signed cookie value |
| `lib/session.ts` | `getSession`, `startSession`, `endSession`, `requireSession`, `requireStaff`, `requireStudent` (= the "guards", API), `pageStaff`, `pageStudent` (page guards that redirect, D-105) |
| `server/auth.ts` | `loginSchema`, `login()` (lockout + verify + start session), `logout` |
| `app/api/auth/login/route.ts` | `POST` → `login()` |
| `app/api/auth/logout/route.ts` | `POST` → `logout()` |
| `app/login/page.tsx` | The one sign-in page (D-052) → `LoginPage` |
| `app/login/staff/page.tsx`, `app/login/student/page.tsx` | Old addresses: redirect to `/login` |
| `components/login-page.tsx` | Server: redirects if already signed in; loads demo accounts (groups: Staff, Students); renders `LoginForm` |
| `components/login-form.tsx` | Client: page layout (green side panel) + email/password form; POSTs `{email, password}`; on success `router.replace(body.home)` |
| `app/(app)/staff/layout.tsx`, `app/(app)/student/layout.tsx` | Page guard: redirect if no session / wrong role |
| `components/sign-out-button.tsx` | POSTs `/api/auth/logout` |
| `server/students.ts` | Create: temp password (D-047). Create + edit: `assertEmailNotStaff` (D-052) |
| `lib/demo.ts` | `DEMO_PASSWORDS`, `demoMode()` (`DEMO_MODE=true`) |
| `tests/auth.test.ts` | Hash/verify, salting, malformed hash, temp password, token round-trip/tamper/secret/expiry/garbage |
No `middleware.ts`: guarding is done in layouts (pages) and in every API route (data).

## 3. Password hashing (`lib/password.ts`, D-044)
- Algorithm: Node `crypto.scrypt`, N=16384, r=8, p=1, keylen 64, 16-byte random salt.
- Stored format: `scrypt$N$r$p$salt$hash` (base64url). Params are stored, so cost can be raised later without breaking old hashes.
- Verify: parse → re-derive with stored params → `timingSafeEqual`. Null/malformed → `false` (never throws).
- `dummyHash()`: one cached hash of a random password; verified against when the email is unknown (equal timing).
- `temporaryPassword()`: `word-NNNN-word` (e.g. `kite-9142-moss`) from `randomBytes`.

## 4. Session token (`lib/token.ts`, `lib/session.ts`, D-045)
- Payload: `{ sub: userId, role: "staff"|"student", exp: ms }`.
- Cookie value: `base64url(JSON) + "." + HMAC-SHA256(data, SESSION_SECRET)` (base64url).
- `readToken` rejects: missing, no dot, bad signature (`timingSafeEqual`, length-checked), bad JSON, wrong field types, unknown role, expired. Returns `null`, never throws.
- Cookie `sms_session`: httpOnly, SameSite=Lax, Secure in production (override with `COOKIE_SECURE="true"|"false"`; Docker sets `false` since it serves plain http, D-137), path `/`, maxAge 8 h. No sessions table; logout = delete cookie.
- `SESSION_SECRET` must be ≥32 chars; a value starting `change-me` (the `.env.example` one) is refused unless `DEMO_MODE=true` (D-048) → 500 `CONFIG`.
- `getSession()` re-reads the user from DB **every request**: staff must exist and be `isActive`; student must exist. Deactivated/deleted → `null` immediately.

## 5. Login flow (`server/auth.ts`, D-046)
```
/login form → POST /api/auth/login {email, password}        (no role; an extra "role" key is ignored by zod)
 1. zod: email trimmed+lowercased+valid; password 1..200
 2. lockout key = email; if ≥5 failures and lock not expired → 429 LOCKED ("Try again in N minutes")
 3. look up BOTH tables in parallel:
      staff   = staffUser.findFirst({email, isActive: true})
      student = student.findUnique({email})
 4. ALWAYS two scrypt checks in parallel (dummyHash for a missing account) → timing reveals nothing
 5. role = staff if staff hash exists and matches; else student if student hash exists and matches
    (both matching can't happen with D-052 data; if legacy data had it, staff wins)
 6. no match → failures++ (lock window 15 min from last failure) → 401 BAD_CREDENTIALS
    "Email or password is incorrect."  (same message for every case: no account enumeration)
 7. success → clear failures, startSession(role, id) → { role, home: "/staff" | "/student" }
form → router.replace(home); router.refresh()
```
- Lockout store is an in-memory `Map`: single instance only, reset on restart. Scaling out needs a shared store (Redis/DB).
- Field errors come back as `error.fields`; the form shows the first one.

## 5b. Sign-in page (D-052)
- One page, one form for everyone: email + password, no role choice. Green side panel: "One sign-in for the Registry and its students… your email decides."
- The role only shows after sign-in: staff → green Registry panel, students → plum portal (D-049).
- DEMO_MODE: demo list grouped "Staff · password …" / "Students · password …"; click fills both fields.
- History: D-051 had a Staff/Student switch; removed in D-052 at the user's request.

## 6. Guards (the Laravel-"guard" equivalent)
| Layer | Mechanism | Wrong/no session |
|---|---|---|
| Staff pages | `(app)/staff/layout.tsx`: `getSession()` | none → `/login`; student → `/student` |
| Student pages | `(app)/student/layout.tsx` | none → `/login`; staff → `/staff` |
| Login pages | `LoginPage`: already signed in → own home | — |
| API, staff-only | `requireStaff()` | 401 `UNAUTHENTICATED` / 403 `FORBIDDEN` "Staff only." |
| API, student-only | `requireStudent()` | 401 / 403 "Students only." |
| API, shared + ownership | `requireSession()` then check, e.g. `api/students/[id]/account`: student may read only `s.student.id === id` | 403 |
Pages that need the user call `pageStaff()`/`pageStudent()`, never `requireStaff()`/`requireStudent()`: layout and page render in parallel, so the layout redirect may not run first and the 401 would show as a runtime error (D-105). Pages guards are UX only; API checks are the real enforcement (brief: rules server-side).
One cookie = one role at a time. Signing in as the other role replaces the session.

## 7. Account creation
- **Student** (D-047): `POST /api/students` (staff) → `temporaryPassword()` → only the hash saved → plain text returned once in the response → shown once in `student-form.tsx`. Not stored, not re-viewable.
- **Staff**: seed only (no UI for creating staff).
- Demo (`DEMO_MODE=true`): seed sets shared passwords (`DEMO_PASSWORDS`: staff and student both `password` (D-091), D-075: every existing student also reset to it); login page lists demo accounts to click-fill.

## 7b. My profile (staff, D-119)
- Page `/staff/profile` (sidebar user row → "View profile"; avatar on small screens). Server `server/profile.ts`; API `PATCH /api/me/profile` {name, email}, `POST /api/me/password` {current, next, confirm}; both `requireStaff`, act on the signed-in account only.
- Email change: lowercased, must be unused by any staff **or** student (D-052 one email = one sign-in) → 409 otherwise.
- Password change: current password verified (scrypt) → 400 on `current` if wrong; new ≥ 8 chars, = repeat, ≠ current (zod); stored as a new scrypt hash.
- DEMO_MODE: seeded demo accounts (`DEMO_NOTES`) can't change email or password (403 `DEMO_LOCKED`) so the shared logins keep working; name can change.
- Audit: `staff.profile_updated` (before/after name+email), `staff.password_changed` (no secret); "Last changed" on the page reads the latest one.

## 7c. My profile (student, D-122)
- Page `/student/profile` (name/avatar in the portal bar → link). Details are **read-only** (staff own them: name, number, email, DOB, programme, year, status); a note says to contact the Registry for corrections.
- Password card: same `PasswordForm` and rules as staff (§7b). `POST /api/me/password` now uses `requireSession` and branches by role → `changeStudentPassword`. Demo accounts locked (403 `DEMO_LOCKED`) in DEMO_MODE.
- Audit `student.password_changed` (actor STUDENT, no secret); shown as "Password changed by the student" in the staff student report; "Last changed" reads the latest one.

## 8. Known gaps / possible next changes
- Staff (`/staff/profile`, D-119) and students (`/student/profile`, D-122) can change their own password. Still missing: forgot-password/reset, forcing the "temporary" student password to change, and ending other sessions after a password change (tokens are stateless, valid until they expire, max 8 h).
- Lockout is per instance, in memory.
- No CSRF token: relies on SameSite=Lax + JSON POST.
- If staff creation is ever added (UI/API), it must also check that no student has that email (mirror of `assertEmailNotStaff`).
- Cross-table email rule is app-level only (no DB constraint across two tables); a DB trigger could back it up.

## Change log
| Date | Change |
|---|---|
| 2026-12-05 | Doc created from code (no code change). D-050: keep two tables. |
| 2026-12-05 | D-051: one `/login` page with Staff/Student switch; old pages redirect; guards → `/login?as=<role>`; student enrol card says "/login (choose Student)"; README updated. Backend unchanged. |
| 2026-12-05 | D-052: switch removed. Login sends `{email,password}`; server checks both tables (2 scrypt), role = matching account; lockout key = email. Student enrol/edit refuses a staff email (409). `?as=` dropped, all links/guards → `/login`. Verified live on :3000. |
| 2026-12-07 | D-137: `COOKIE_SECURE` env overrides the Secure flag (default unchanged). Verified: production build + `COOKIE_SECURE=false` → Set-Cookie without Secure, signed-in `/staff` 200. |
