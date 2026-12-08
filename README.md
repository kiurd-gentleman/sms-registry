# SMS Registry

[![CI](https://github.com/kiurd-gentleman/sms-registry/actions/workflows/ci.yml/badge.svg)](https://github.com/kiurd-gentleman/sms-registry/actions/workflows/ci.yml)

Registry module for a Student Management System: enrolment, fees, coursework submissions and results.
Next.js 16 (App Router) · PostgreSQL · Prisma 7 · Tailwind 4 + shadcn/ui · zod.

Staff and students sign in on **one page** (`/login`: just email and password, no role choice; the server finds the role from the email) and then work in **separate panels**, each in its own colours: the Registry panel for staff (navy and blue, with a sidebar), the Student portal for students (indigo and saffron). Demo accounts are under *Sign-in and security* below.

**Design notes:** every business rule and trade-off is recorded as a numbered decision in [`docs/DECISIONS.md`](docs/DECISIONS.md). Code comments refer to them by ID, e.g. `// D-072` (a payment can't exceed what's owed). Deeper write-ups: [fees](docs/FEES.md), [schema](docs/SCHEMA.md), [sign-in](docs/AUTH.md), [API and data flow](docs/DATA_FLOW.md), [UI](docs/UI.md), [AI usage log](docs/AI_LOG.md).

---

## Run it

There are three parts. Only the first is needed to use and review the registry:

| Part | What it is | Where | Needs |
|---|---|---|---|
| **SMS Registry** | The app: staff panel + student portal, with demo data | http://localhost:3000 | Option A **or** B below |
| **AI assistant** (optional) | Staff ask questions in plain words inside the app; look-only | AI assistant in the staff menu | Claude or Codex access, see [Set up the AI features](#set-up-the-ai-features-optional) |
| **Dev Studio** (optional) | Developer panel where AI agents build code changes on their own branch | http://127.0.0.1:4100 | Docker (Option A starts it), or the manual steps in [Set up the AI features](#set-up-the-ai-features-optional) |

**What you need installed**

| Tool | For | Check |
|---|---|---|
| **Git** | Getting the code; Dev Studio's branches | `git --version` |
| **Docker Desktop** (Option A) | Runs the database, app and Dev Studio for you | `docker compose version` |
| **Node.js 20.19+** and **PostgreSQL 14+** (Option B) | Running it yourself | `node -v`, `psql --version` |
| **Claude Code** (optional) | AI features with a Claude subscription: `npm install -g @anthropic-ai/claude-code`, then run `claude` once and sign in | `claude --version` |

**Get the code**

```bash
git clone https://github.com/kiurd-gentleman/sms-registry.git
cd sms-registry
```

Then pick **Option A** (Docker, everything in one command) or **Option B** (Node + PostgreSQL on your machine). Both end at **http://localhost:3000** with the demo data loaded.

### Option A: Docker, one command (app + Dev Studio + database)

Needs only **Docker Desktop** (or Docker Engine + Compose v2).

```bash
docker compose up -d              # first start takes a few minutes (installs packages, compiles)
docker compose logs -f app        # optional: watch the setup (Ctrl+C stops watching, not the app)
```

| Opens at | What |
|---|---|
| http://localhost:3000 | **SMS Registry** (dev mode) |
| http://127.0.0.1:4100 | **Dev Studio**, the development panel (only reachable from your own machine) |
| `localhost:5432` | PostgreSQL 17 (user / password / database: `sms`) |

Everything a new developer would do by hand runs automatically on start, and each step is skipped once done:

1. creates `.env` from `.env.example` with a random `SESSION_SECRET` (if there is no `.env` yet);
2. installs packages (again only when `package-lock.json` changes) and generates the Prisma client;
3. creates the extra databases: `sms_shadow` (for new migrations) and `sms_studio_test` (Dev Studio's test DB);
4. applies all migrations;
5. loads the demo data, **on the very first start only** (a restart never wipes your changes);
6. starts the app, then Dev Studio once the app is ready.

| Task | Command |
|---|---|
| Stop (data kept) | `docker compose down` |
| Stop and delete everything (database, packages) | `docker compose down -v` |
| Reset to fresh demo data | `docker compose exec app npm run db:seed` |
| Run the tests / type check / lint | `docker compose exec app npm test` (or `npm run typecheck`, `npm run lint`) |
| After changing `.env` | `docker compose up -d` (recreates the containers that use it) |

**Dev Studio needs two settings** to build changes. Put them in `.env` (created on the first start), then run `docker compose up -d` again:

- `GIT_USER_NAME` and `GIT_USER_EMAIL`: it commits each build on its own branch.
- Claude access (AI assistant **and** Dev Studio): `ANTHROPIC_API_KEY`, **or** `CLAUDE_CODE_OAUTH_TOKEN` to use your Claude subscription. Easiest: paste it in **AI assistant → Settings → Claude Code → Save token**. That writes it to `.env`, and the app and Dev Studio use it straight away, no restart (D-143). Get one by running `claude setup-token` in a normal terminal on your machine. It is a separate token on the same plan, so Claude Code on your machine stays signed in (D-139).

The project folder is shared with the containers, not copied: Dev Studio works on your real git repository (branches, merges into `main`; it never pushes). Packages live in a Docker volume, so the Linux and host `node_modules` never mix. **Code changes:** a project folder on a Windows drive (`C:`, `D:`) doesn't pass file-change events into Docker, and Next.js 16's Turbopack has no polling fallback, so after editing code run `docker compose restart app` (or `studio`). For live reload, and a much faster start, clone the repo inside WSL (e.g. your Ubuntu home folder) and run `docker compose up -d` there (D-141).

**Production-style instead** (app built into an image and served with `next start`, no Dev Studio): `docker compose -f docker-compose.prod.yml up -d --build`.

### Option B: Manual run (Node on your machine)

**You need:** Node **20.19+** (tested on 24; check with `node -v`) and PostgreSQL **14+**, either installed on your machine or in Docker.

Run every command from the project folder (`sms-registry`). Windows: PowerShell or Command Prompt; where a command differs, both are shown.

#### Step 1. Get a database

Pick **one**:

**(a) PostgreSQL in Docker** (nothing else to install). Creates user `sms` / password `sms` and database `sms` (`sms_shadow` is only needed for creating new migrations):

```bash
docker compose up -d db
```

**(b) PostgreSQL already installed on your machine.** Create the app's user and databases **once**, as the `postgres` superuser (it asks for the password you chose when installing PostgreSQL):

```bash
psql -U postgres -c "CREATE ROLE sms LOGIN PASSWORD 'sms' CREATEDB;" -c "CREATE DATABASE sms OWNER sms;" -c "CREATE DATABASE sms_shadow OWNER sms;"
```

- **`psql` is not recognized** (the Windows installer doesn't add it to PATH): call it by its full path (change `17` to your version). PowerShell:
  ```powershell
  & "C:\Program Files\PostgreSQL\17\bin\psql.exe" -U postgres -c "CREATE ROLE sms LOGIN PASSWORD 'sms' CREATEDB;" -c "CREATE DATABASE sms OWNER sms;" -c "CREATE DATABASE sms_shadow OWNER sms;"
  ```
  Command Prompt: the same line without the leading `& `.
- **Prefer a GUI?** In pgAdmin: *Login/Group Roles → Create*: name `sms`, password `sms`, privileges *Can login* + *Create databases*. Then *Databases → Create* twice: `sms` and `sms_shadow`, owner `sms`.
- **"role sms already exists"**: already done, just make sure both databases exist.
- **Your own user instead of `sms`**, or **PostgreSQL on another port** (e.g. 5433): fine, put that user, password and port in both URLs in `.env` (step 2).

#### Step 2. Create `.env`

```bash
cp .env.example .env              # macOS / Linux / Git Bash
Copy-Item .env.example .env       # Windows PowerShell
copy .env.example .env            # Windows Command Prompt
```

The defaults work as they are with step 1 (a) or (b): `DATABASE_URL="postgresql://sms:sms@localhost:5432/sms?schema=public"`. Change it only if your user, password, port or database name differ. The example `SESSION_SECRET` is accepted for the demo (`DEMO_MODE="true"`); for anything real, replace it with the output of `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`.

#### Step 3. Install, set up, run

```bash
npm install                       # packages + Prisma client
npm run setup                     # creates the tables (migrations) + loads the demo data
npm run dev                       # starts the app
```

- `npm install` prints a few `npm warn … peer dependency eslint` lines: harmless (one lint plugin lists ESLint 9; the project uses 10).
- `npm run setup` ends with `Seeded <this year> (+ <last year>): { … students: 33 … }`. That means the database is ready.

#### Step 4. Open it

Open **http://localhost:3000** → **Sign in** → pick any account from the **Demo accounts** list under the form (password `password`), e.g. `registry@example.edu` for staff, `ayesha.rahman@student.example.edu` for a student.

**Later:** `npm run db:seed` resets to fresh demo data. After pulling new code: `npm install`, then `npx prisma migrate deploy` (keeps your data). Production build instead of dev mode: `npm run build` then `npm start`.

**Optional next:** the AI assistant and Dev Studio, see [Set up the AI features](#set-up-the-ai-features-optional).

(Prisma's PGlite server `npx prisma dev` also works instead of PostgreSQL: use the URL it prints, plus `SHADOW_DATABASE_URL` on its second port and `DB_POOL_MAX=1`. It doesn't survive a reboot.)

### Set up the AI features (optional)

The registry works fully without these. Each needs **one** way to reach an AI model.

#### 1. Choose how to connect (one of these)

| Connection | What you need | Good for |
|---|---|---|
| **Claude Code** (your Claude subscription) | Install Claude Code: `npm install -g @anthropic-ai/claude-code`, then run `claude` once and sign in. Docker: also run `claude setup-token` and put the result in `.env` as `CLAUDE_CODE_OAUTH_TOKEN="…"` | Running on your own machine |
| **Anthropic API key** | A key from console.anthropic.com (`sk-ant-api…`) | Any setup; pay per use |
| **OpenAI Codex** | An OpenAI API key, or a Codex access token (ChatGPT plan) | If you prefer OpenAI |

#### 2. AI assistant (inside the app)

1. Start the app (Option A or B) and sign in as staff: `registry@example.edu` / `password`.
2. Open **AI assistant → Settings** in the side menu.
3. Choose the connection: **Claude Code**, **API key** (paste it, it's stored encrypted), or **Codex** (paste the key or token; written to `.env`). Press **Test connection**: it should say OK.
4. Go to **AI assistant → Ask** and try an example, e.g. *"Who is more than 30 days late on fees?"*. The answer appears in a few seconds to a minute; **My tasks** keeps every question.

It only looks things up: asked to change a record or touch a file, it says so and points to the right page. To switch it off: `AI_ENABLED="false"` in `.env`.

#### 3. Dev Studio

**With Docker (Option A):** it's already running at http://127.0.0.1:4100. In `.env` set `GIT_USER_NAME`, `GIT_USER_EMAIL` and Claude access (`CLAUDE_CODE_OAUTH_TOKEN` or `ANTHROPIC_API_KEY`), then `docker compose up -d` again. Its test database is created for you. Continue at step 6 below.

**Manually (Option B done first, from the project folder):**

1. **Git identity** (Studio commits each build on its own branch). Skip if `git config user.name` already prints a name:
   ```bash
   git config user.name "Your Name"
   git config user.email "you@example.com"
   ```
2. **Install Dev Studio's packages** (once):
   ```bash
   npm --prefix studio install
   ```
3. **Create its throwaway test database** (builds run the tests against it; never use the real `sms` database). Create it once:
   ```bash
   psql -U postgres -c "CREATE DATABASE sms_studio_test OWNER sms;"
   ```
   (With the Docker database from step 1 (a): `docker compose exec db psql -U sms -d sms -c "CREATE DATABASE sms_studio_test;"`.)
4. **Give it the tables and demo data:**
   ```bash
   # macOS / Linux / Git Bash
   DATABASE_URL="postgresql://sms:sms@localhost:5432/sms_studio_test?schema=public" npx prisma migrate deploy
   DATABASE_URL="postgresql://sms:sms@localhost:5432/sms_studio_test?schema=public" npx prisma db seed
   ```
   ```powershell
   # Windows PowerShell
   $env:DATABASE_URL="postgresql://sms:sms@localhost:5432/sms_studio_test?schema=public"
   npx prisma migrate deploy
   npx prisma db seed
   Remove-Item Env:DATABASE_URL
   ```
5. **Tell Studio about it:** create `studio/.env.local` with:
   ```
   STUDIO_TEST_DATABASE_URL="postgresql://sms:sms@localhost:5432/sms_studio_test?schema=public"
   ```
   (Optional: `ANTHROPIC_API_KEY="sk-ant-api…"` here too, instead of saving a key in Studio's Settings.) Without a test database Studio still works, but database tests are skipped and builds can't create migrations.
6. **Start it** from the project folder, and open **http://127.0.0.1:4100** (only `localhost`/`127.0.0.1` work; other addresses get 403):
   ```bash
   npm run studio
   ```
7. **Connect it:** Dev Studio → **Settings → Connection**: choose Claude Code, an API key, or OpenAI Codex, then **Test connection**.
8. **Your first build:**
   1. Make sure your work is committed: builds start from the last commit of `main`, and merging needs a clean `main`.
   2. **New build** → describe the change in plain words (e.g. *"Add a phone number to the student form"*), choose the areas, and say what "done" means.
   3. The Planner writes a plan → read it and **Approve plan** (or ask for changes).
   4. Coder → Tester → Docs → Review run on their own branch (`studio/<name>`, folder `../sms-wt/<name>`). Watch the activity; you can message the agents or stop the build.
   5. **Review & merge:** read the checks, summary and diff, tick **I have read**, then **Merge** (squashes into `main`).
   6. Studio never pushes: run `git push` yourself when you're happy.

Limits per build (in `.devstudio.json`): 45 minutes of agent work, $6, 3 fix attempts; a build pauses and asks when it reaches one. Dev Studio's own tests: `npm --prefix studio test`.

### Common problems

| Problem | Fix |
|---|---|
| `npm install` fails with `PrismaConfigEnvError: Cannot resolve environment variable: DATABASE_URL` (older copies) or `npm run setup` says `Connection url is empty` | There is no `.env`. Do step 2, then run the command again |
| `P1000: Authentication failed against database server` | The user/password in `DATABASE_URL` doesn't match the database. Re-run step 1 (b), or put your own user and password in `.env` |
| `P1001: Can't reach database server at localhost:5432` | PostgreSQL isn't running, or runs on another port. Windows: *Services* → start **postgresql-x64-NN**. Docker: `docker compose up -d db` and wait a few seconds. Other port: change `5432` in `.env` |
| `psql` is not recognized | Use its full path (step 1 b) or pgAdmin |
| Port 5432 already in use (Docker) | A local PostgreSQL already uses it: use that one (step 1 b) instead, or set `DB_PORT=5439` in `.env` and use `5439` in `DATABASE_URL`. A second local PostgreSQL service may already use 5433 |
| Port 3000 already in use | Option A: set `APP_PORT=3001` in `.env`. Option B: `npm run dev -- -p 3001` |
| After `npm start`, signing in just returns to the sign-in page when opened by IP or another host name over `http://` | Set `COOKIE_SECURE="false"` in `.env` (production builds mark the cookie HTTPS-only; browsers allow that on `http://localhost` only) |
| Don't run A and B at the same time | Both use port 3000 and the same database |
| AI assistant: "Asking the agents is switched off" | No connection yet: AI assistant → Settings, choose one and **Test connection** (or `AI_ENABLED` is `"false"`) |
| AI assistant / Dev Studio: Claude Code "not signed in" | Run `claude` once in a terminal and sign in (manual run). In Docker, put a `claude setup-token` token in `.env` as `CLAUDE_CODE_OAUTH_TOKEN`, then `docker compose up -d` |
| Dev Studio shows 403 "only answers on localhost" | Open it as http://127.0.0.1:4100 or http://localhost:4100, not by IP or another name |
| Dev Studio: "main checkout has uncommitted change(s)" on merge | Commit or stash your own changes first, then merge |
| Dev Studio: build tests fail with a database error | The test database is missing, empty or not in `studio/.env.local`: repeat Dev Studio steps 3–5 |

### Useful scripts

| Script | Does |
|---|---|
| `npm run setup` | `prisma migrate deploy` + seed |
| `npm run db:seed` | Wipes and re-seeds the demo data (dates are relative to today, so overdue and late examples always work) |
| `npm test` | 84 business-rule, sign-in, database-guard and AI-safety tests (needs a seeded DB) |
| `npm run test:api` | 42 **API tests over real HTTP** against the running app: sign-in and lockout, 401/403 for every role, validation errors, overpayment, duplicates, stale grades, fake PDF, late resubmission, published-only marksheet, grade bands. They create their own programme and students, so seeded records aren't needed or changed |
| `npm run test:e2e` | 5 **browser journeys** in Chromium (Playwright): enrol a student, take a payment, hand in on time and late, grade and publish, staff pages refused to students. First time: `npx playwright install chromium` |
| `npm run typecheck` / `npm run lint` / `npm run build` | Quality checks |
| `npm run studio` | Starts Dev Studio on http://127.0.0.1:4100 (first: `npm --prefix studio install`) |
| `npm --prefix studio test` | 23 Dev Studio guardrail tests (what build agents may edit and run) |

`test:api` and `test:e2e` need the app running (`npm run dev`, or Docker). For another address set `API_BASE_URL` (e.g. `http://localhost:3002`): both suites create their test data through it, and the browser tests use it as their address too. Setting only `E2E_BASE_URL` would send the test data to `localhost:3000`. They add clearly named "API Test …" records; `npm run db:seed` resets the database. **CI** (`.github/workflows/ci.yml`) runs all of it on every push against a fresh database: type check, lint, unit tests, production build, then the API and browser tests against the running build, plus Dev Studio's guardrail tests.

### Environment variables

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | yes | PostgreSQL connection string |
| `SHADOW_DATABASE_URL` | only for `prisma migrate dev` | Scratch DB (`sms_shadow`) Prisma uses to check new migrations |
| `SESSION_SECRET` | yes | Signs the session cookie. 32+ random characters (command in `.env.example`). The example value is refused unless `DEMO_MODE="true"` |
| `DEMO_MODE` | no (false) | `"true"` lists the demo accounts on the sign-in pages and shows a sample record on the home page. Set `false` for a real deployment |
| `DB_POOL_MAX` | no | Connection pool size. Set to `1` for `prisma dev`, which serves one connection at a time |
| `APP_CURRENCY` | no (GBP) | ISO currency for all money. One institution has one currency |
| `APP_TIMEZONE` | no (Europe/London) | Defines "today" for overdue checks, and how deadlines are displayed |
| `APP_LOCALE` | no (en-GB) | Number and date formatting |
| `UPLOAD_DIR` | no (./uploads) | Where submitted files are stored |
| `COOKIE_SECURE` | no (true in production builds) | `"false"` lets a production build sign in over plain `http://` (the Docker setup sets this). Keep `true` behind HTTPS |
| `SEED_DEMO_DATA` | no (true) | Docker only: load demo data on the first start. `"false"` starts with an empty database |
| `APP_PORT` / `DB_PORT` / `STUDIO_PORT` | no (3000 / 5432 / 4100) | Docker only: ports published on your machine |
| `GIT_USER_NAME` / `GIT_USER_EMAIL` | Docker + Dev Studio | Identity for Dev Studio's build commits inside the container |
| `CLAUDE_CODE_OAUTH_TOKEN` | no | Dev Studio in Docker with your Claude subscription (`claude setup-token`) instead of an API key |
| `ANTHROPIC_API_KEY` | no | Fallback key for the AI assistant. Staff can instead save a key (stored encrypted) or switch to **Claude Code** (the server computer's Claude Code sign-in) in AI assistant → Settings |
| `AI_ENABLED` | no (true) | `"false"` switches asking the AI assistant off |
| `CODEX_API_KEY` / `CODEX_ACCESS_TOKEN` | no | Optional **Codex (OpenAI)** connection for the AI assistant: an OpenAI API key, or a Codex access token for a ChatGPT plan. Easiest to set in AI assistant → Settings → Codex (writes `.env`, no restart) |
| `AI_CODEX_MODEL` | no (Codex default) | Model Codex uses |

`.env` is gitignored. Only `.env.example` is committed.

---

## Sign-in and security

| Account | Email | Password |
|---|---|---|
| Registry officer | `registry@example.edu` | `password` |
| Module leader | `module.leader@example.edu` | `password` |
| Any student | e.g. `ayesha.rahman@student.example.edu` | `password` |

With `DEMO_MODE="true"` the sign-in page lists every demo account (staff and students). Click one to fill in the form.

- **Two separate panels.** The server checks the session on `/staff/*` and `/student/*`. Signed out → `/login`; wrong role → back to your own panel.
- **Every API route checks again**: 401 when signed out, 403 for the wrong role or someone else's record. The pages are not the only guard.
- **Passwords** are hashed with scrypt (salted; Node's standard library). The hash column is left out of every database query by default, so it can't leak into an API response. Only the sign-in check reads it.
- **Session**: an HMAC-signed, httpOnly, SameSite=Lax cookie, 8 hours. Editing it (say, changing the role to staff) breaks the signature. The user is re-read on every request, so a deactivated staff account is locked out at once.
- **Sign-in attempts**: the same message for every failure ("Email or password is incorrect"), the same response time for unknown emails, and 15 minutes locked after 5 failures.
- **New students**: enrolling a student creates a one-time temporary password, shown to staff once. Only its hash is stored.

Staff and students can change their own password (My profile). Not built (outside the brief): password reset by email, staff permission levels.

## Try the edge cases (seed data)

Seed: 3 programmes (BSc Computer Science £9,250 in 3 installments; MBA £12,000 in 10; MSc Data Science £14,500 in 4), 6 modules, 7 assessments, 33 students, 88 ledger entries (two reversals), 29 grades (published, draft, withheld) and ungraded work. The 8 students below show one edge case each; the other 25 are a realistic cohort around them (bursaries, a sponsor, part payments, every overdue bucket, withdrawals, a deferral, non-submissions, a Fail, a misconduct hold). The sign-in page notes what each one shows.

| Student | What to look at |
|---|---|
| **Ayesha Rahman** | Paid on time. Resubmitted before the deadline (two versions). Grade changed 68 → 72 *after* publication, with a reason in the audit trail. Distinction |
| **Daniel Okafor** | 60+ days overdue. Result **withheld** for fees, so the student sees "withheld", not a mark. Submitted late. Publishing to him returns `409 OVERDUE_FEES` until staff confirm |
| **Priya Nair** | Scholarship discount. A bounced cheque was **reversed** (ledger entry, not a deletion). Mark of exactly **40** = Pass |
| **Tom Fischer** | **Deferred**: can't submit work |
| **Lena Kowalski** | **Withdrawn**: future installments cancelled, past ones still owed. Mark 39 = Fail, published with the overdue warning confirmed |
| **Marcus Chen** / **Sofia Martins** | Overdue 0–30 and 31–60 days. Draft grades (60, 70) not yet visible to them |
| **James Whitfield** | Previous year, **Completed**, paid in full then given a £150 bursary, so a £150 **credit** balance |

The **Today** page (staff home) shows overdue fees by age bucket, late work waiting for a grade, results ready to publish and upcoming deadlines.

---

## How the brief's requirements are met

| Brief | Implementation |
|---|---|
| Student ID `SMS-2025-0001` | `SMS-<enrolment year>-<seq>`. Generated atomically per year (`INSERT … ON CONFLICT DO UPDATE … RETURNING`), so two simultaneous enrolments can't get the same number |
| Search & filter | Name, email, or ID (case-insensitive, trigram index) + programme + status |
| Fee per programme, balance, overdue flag | Fee is per programme **per academic year**, copied to the student at enrolment so later price changes don't rewrite history. Balance and overdue are **calculated, never stored** |
| Payments | Append-only ledger. Mistakes are fixed by a reversal entry. References are unique; future dates and zero amounts are rejected |
| One submission per student per assessment | One `submissions` row (unique) + immutable `submission_versions` (history). An identical re-upload is detected by SHA-256 |
| Resubmit before deadline, late accepted but flagged | See *Assumptions* for the late rule |
| PDF/DOCX | Checked by file content (magic bytes), not by extension. Max 10 MB |
| Pass/Merit/Distinction | One SQL function `classify()` used by views. The app has a mirror for the UI, and a test checks both agree at every boundary |
| Students see results only after publication | Students read **only** from the `v_student_marksheet` view, which filters out drafts. A draft can't leak through a forgotten `where` |

**Enforced on the server, not just the UI:** zod validation on every route, plus database CHECK constraints (27), triggers (append-only payments, submission versions, audit log; status state machine) and unique constraints. `npm test` runs raw SQL that tries to bypass the app and checks the database refuses it.

---

## Assumptions (where the brief was silent or contradictory)

Each one is logged with its reason as a numbered decision (D-001…) in [`docs/DECISIONS.md`](docs/DECISIONS.md).

1. **"Overdue" needs a due date.** The brief gives none. Fees are split into installments with due dates. An installment is overdue when payments (applied oldest first) don't cover it and its due date has passed. Overdue amounts are aged into 0–30, 31–60 and 60+ days. **While a student is Deferred**, their past-due installments are *on hold*, not overdue: still owed, but not flagged, not in the overdue report and not blocking results. If they return, the same installments count as overdue again.
2. **Late vs. resubmission.** Before the deadline, resubmit freely. After it, a student who submitted nothing may submit once (flagged late), but an on-time submission can't be replaced by a late one. An optional hard cut-off (`closesAt`) closes the assessment completely.
3. **Who can submit:** only **Enrolled** students, and only to assessments on their own programme.
4. **Status lifecycle:** Enrolled → Deferred / Withdrawn / Completed; Deferred → Enrolled / Withdrawn; Withdrawn and Completed are final. Defer and withdraw need a reason. Withdrawal cancels future installments.
5. **Grades** are whole numbers 0–100. Below 40 is a Fail (the brief lists only passing bands). "Did not submit" is recorded explicitly, not as a fake 0.
6. **Publish/withhold "per student"** works per student (all their results at once) and per grade. Withholding needs a reason. Publishing to a student with overdue fees returns a warning that staff must confirm. Nothing is auto-withheld silently.
7. **Changing a published grade** needs a reason and is written to the audit log. Two markers editing the same grade get `409 STALE` instead of silently overwriting each other (optimistic lock).
8. **Currency and timezone** are deployment settings (one institution = one currency). Times are stored in UTC.

## Known limitations (found, not built)

The brief doesn't cover these cases, so I listed them instead of building beyond the brief. Found in a corner-case audit of the server code (2026-12-06), checked again in the code on 2026-12-08.

| Case | What happens today | Workaround now | How I'd handle it |
|---|---|---|---|
| **Student enrolled mid-year** | The fee plan starts at the academic year's start, so installments already past their date are **overdue on the day of enrolment** | Staff record the payment or adjust the fee on day one | Move installments already due to the enrolment date (or spread them over the ones left) |
| **Editing a withheld mark** | A reason is required to change a **published** mark, but not a **withheld** one (`src/server/results.ts`) | The change is still in the audit log (before/after, who, when) | Require a reason once a mark has left Draft |
| **Refunds** | No refund type. A payment can only be **reversed** (for mistakes, e.g. a bounced cheque) | Reverse the payment, with a reason | A Refund entry that reduces credit, with its own reference and approval |
| **Payment references** | Unique across **all** students, so two students' bank transfers can't share a reference | Add a suffix (e.g. `BT-1234-A`) | Unique per student + method, or per bank statement line |
| **Editing an assessment** | Title, deadline and cut-off can't be changed after creation | Create a new assessment | Edit allowed until the first submission; deadline moves logged in the audit |
| **Extension for one student** | One deadline for everyone; late is late | Mark the late submission on its merits | Per-student deadline override with a reason, used by the late check |

Also known: no forgot-password / reset, sign-in lockout is per server instance, and re-pricing a fee replaces its plan (the old plan stays only in the audit log). More detail: [FEES.md §8](docs/FEES.md), [AUTH.md §8](docs/AUTH.md).

---

## Data model

`prisma/schema.prisma` (14 models) + two SQL migrations for constraints, functions, views and triggers.

```
Programme ─┬─ ProgrammeFee (per AcademicYear)
           ├─ Module ── Assessment ── Submission ── SubmissionVersion (append-only)
           └─ Student ─┬─ FeeAssignment ── Installment
                       ├─ Payment (append-only; REVERSAL links to its PAYMENT)
                       ├─ Grade (DRAFT / PUBLISHED / WITHHELD, version lock)
                       └─ Submission
AuditLog (append-only) · StaffUser · StudentNumberSequence
SQL: classify(), installment_status(as_of), v_grade_results, v_student_marksheet
```

---

## API

Every mutation goes through these REST routes; the UI uses them too. Errors share one shape: `{ "error": { "code", "message", "fields?" } }`.

| Method & path | Who | Purpose |
|---|---|---|
| `POST /api/auth/login`, `POST /api/auth/logout` | anyone | Sign in (`email`, `password`; role found from the email) / sign out |
| `GET /api/session` | signed in | Who is signed in |
| `GET/POST /api/students` | staff | Search & filter / enrol |
| `GET/PATCH /api/students/:id` | staff | Detail / edit |
| `POST /api/students/:id/status` | staff | Status change (state machine) |
| `GET /api/students/:id/account` | staff, own student | Installments, ledger, balance, overdue |
| `POST /api/students/:id/payments` | staff | Record payment. Can't exceed what's still owed → 409 `OVERPAYMENT` |
| `POST /api/payments/:id/reverse` | staff | Reverse a payment |
| `POST /api/students/:id/fees` | staff | Assign / re-price a year's fee |
| `GET/POST /api/programmes` | staff | List programmes (modules, enrolled count) / create one (code unique) |
| `POST /api/programmes/[id]/modules` | staff | Add a module to a programme (code unique) |
| `PATCH/DELETE /api/modules/[id]` | staff | Edit module code/title; delete only a module with no assessments → else 409 `IN_USE` |
| `PATCH/DELETE /api/programmes/[id]` | staff | Edit name/code/length; delete only an unused programme (no students, no modules) → else 409 `IN_USE` |
| `GET/PUT /api/fees/programme` | staff | Programme price per year (GET: every programme × year with who the price reaches) |
| `POST /api/fees/programme/[id]/apply` | staff | Apply a price to enrolled students: charge those with no fee for that year, move those on an older version of it (discounts kept) |
| `GET /api/fees/overdue` | staff | Overdue report with age buckets |
| `GET/POST /api/assessments` | staff | List / create |
| `GET /api/assessments/:id/gradebook` | staff | Submissions + grades |
| `POST /api/assessments/:id/submissions` | student | Upload (multipart `file`) |
| `GET /api/files/:versionId` | staff, owner | Download a submitted file |
| `PUT /api/grades` | staff | Save grade (`version` for the lock; `reason` after publication) |
| `POST /api/students/:id/results` | staff | `publish` / `withhold` (`confirmOverdue`, `reason`) |
| `GET /api/me/assessments`, `/api/me/marksheet` | student | Own work and published results |
| `GET /api/dashboard` | staff | Today page data |

Status codes: 400 validation (incl. `INVALID_TRANSITION`), 401 signed out or wrong password, 403 wrong role or not your record, 429 too many sign-in attempts, 404 not found, 409 conflict (`DUPLICATE`, `STALE`, `OVERDUE_FEES`, `LATE_RESUBMISSION`, `CLOSED`).

---

## AI features: assistant and Dev Studio

Two separate AI tools, with different jobs. Neither is needed to use the registry, and both are off until a Claude (or Codex) connection is set.

### AI assistant (in the app, for staff): look-only

**AI assistant** in the staff menu (`/staff/ai`). Staff ask in plain words, e.g. *"Who is more than 30 days late on fees?"* or *"Which late submissions aren't graded yet?"*, and get an answer from the live registry data.

- **How it works:** a coordinator splits the question and hands parts to four specialist agents (Students, Fees, Assessments, Results). Each can only use **lookup tools** for its own area. Every step is shown on the task page.
- **It only looks things up (D-162).** No agent has a tool that changes, creates or deletes anything. Asked to withdraw a student, record a payment, publish results, or edit, move or write a file, it says it only looks things up and names the page where staff can do it themselves. This is enforced in code, not only in the instructions: no write tool exists, and the old approval endpoint always returns `403 AI_READ_ONLY`. Tests check that every agent tool is a lookup.
- **No file, shell or web access:** Claude Code runs with no built-in tools in an empty temp folder; Codex runs with its shell off, in a read-only sandbox, with no network.
- **Connection** (AI assistant → Settings): an Anthropic API key (stored encrypted), the server computer's **Claude Code** sign-in, or **Codex** (OpenAI). Rate-limited per staff member; `AI_ENABLED="false"` switches it off.
- **Privacy:** agents see only what a staff account can see, never passwords. The records they look up are sent to the chosen AI service to write the answer.

### Dev Studio (on your machine, for developers)

A separate app in `studio/` (port **4100**, reachable from `127.0.0.1` only, never deployed). You describe a change in plain words, and AI agents build it: **Planner → Coder → Tester → Docs → Review**.

- **Two human gates:** you **approve the plan** before any code is written, and you **merge** after reading the review (checks, summary, diff). Nothing merges on its own, and Studio **never pushes**.
- **Isolated builds:** each build gets its own git worktree and branch (`studio/<name>`), started from the last commit of `main`, with its own throwaway test database (`STUDIO_TEST_DATABASE_URL`) or none. It never gets the real `DATABASE_URL` or `.env`.
- **Guardrails in code:** `.devstudio.json` (committed) lists which files agents may edit (`src/**`, `tests/**`, schema, new migrations, docs) and which commands they may run (test, typecheck, lint, build, migrate on the test DB). `.env*`, applied migrations, `.git`, `git push`, network and destructive commands are blocked. Every Claude tool call is checked before it runs. Codex can't be checked beforehand, so every file it changed is checked after each step and anything not allowed is put back. Agents can't edit `.devstudio.json`. Limits per build (working time, cost, fix attempts) pause and ask.
- **Merge** = squash into `main`, only when the checks pass, "I have read" is ticked and `main` is clean.
- **Run it:** with Docker it starts with everything else (`docker compose up -d`, set `GIT_USER_NAME`/`GIT_USER_EMAIL` and Claude access in `.env`). Manually: `npm --prefix studio install`, then `npm run studio`. Connection in Dev Studio → Settings: Claude Code sign-in, API key, or OpenAI Codex.
- **Tests:** `npm --prefix studio test` (23 guardrail tests, also run in CI). More: [`studio/README.md`](studio/README.md), decisions D-089, D-090, D-096, D-148.

---

## How I used AI

I used Claude Code (Opus 5.5) as a pair programmer throughout, and a Fable 5.2 sub-agent for an independent schema design. Every notable use was logged while working, and this section is drawn from that log.

**What AI did:** read the brief and listed its gaps and contradictions; drafted the schema and then argued against parts of it; wrote most of the code; ran the end-to-end checks over real HTTP.

**What I decided:** every business rule in *Assumptions* (AI proposed options, I chose), the scope (follow the brief first, extras later), and currency/timezone as configuration rather than hard-coded GBP.

**What running it for real caught (AI output that was wrong at first):**
- A trailing comma in AI-written SQL broke the migration. It was caught only because the migration was actually run.
- Next 16 turns on component caching by default, which would serve stale balances. Turned off.
- npm's `latest` Prisma tag was a pre-release (8.0 RC). Pinned to stable 7.10.1.
- The local Postgres (`prisma dev`) accepts one connection at a time. Every API test passed, but pages making parallel queries returned 500. Found by an end-to-end page check, fixed with a configurable pool size.
- An independent AI review of the first schema flagged an assumed currency and a reversal design without its own reference. Both were fixed before any code was written.

- Adding sign-in surfaced three risks, all fixed: Prisma returns every column by default, so password hashes would have appeared in student API responses; Prisma's generated migration tried to drop the two search indexes created in raw SQL; and the public home page would have shown a real student's fees and marks.

**How I checked AI work:** the schema was validated by migrating a real database; `npm test` probes the database guards with raw SQL; 41 API tests in `tests/api/` exercise the routes over real HTTP (a forged session cookie, the sign-in lockout, duplicate email in a different case, stale grade versions, a fake PDF, late resubmission, cross-student access, …) and 5 Playwright journeys in `e2e/` drive the real screens; CI runs both on every push.
