# AI orchestration plan
_Status: proposed (D-081); user chose in-app orchestration (D-082, section C). Nothing built. 2026-12-06._

Two separate tracks. **A** = agents that build/review the code (no change to the running app). **B** = AI features inside the app.

---

## A. Dev-time orchestration (Claude Code)

### Goal
Close the open policy items 7–19 (PROGRESS.md) faster and with an independent review, and leave a visible trail for the 15% "AI usage" score.

### Prerequisites
| # | Item | Why |
|---|---|---|
| 1 | `git init` + first commit (needs user OK) | Worktrees need git; each agent gets its own worktree |
| 2 | Separate test DB (`DATABASE_URL_TEST`), agents never touch the dev DB | Seed wipes live data; Rudyard/MBA decisions still pending |
| 3 | Docs path passed absolute (`D:\personal\test\docs`) | Docs live outside the repo (D-018), worktrees won't contain them |
| 4 | `.claude/agents/`: `brief-reviewer`, `fee-logic`, `test-writer` | Reusable roles with narrow tools |

### Lanes (grouped so agents don't edit the same files)
| Lane | Open items | Main files |
|---|---|---|
| Fees | mid-year enrolment overdue on day one, deferred students accruing overdue, refunds, global payment refs | `lib/installment-plan.ts`, payments routes |
| Results | withheld-grade edit needs a reason | `api/grades`, results routes |
| Assessments | assessment edit, extensions per student | `api/assessments/**`, submissions |
| Rest | items left from 7–19 | as found |

### Workflow (one script, ≤8 agents)
| Phase | Agents | Output | Gate |
|---|---|---|---|
| 1 Rules | 1 (reads DECISIONS, FEES, brief summary) | Proposed rule per item, one line + why | **User approves** before any code |
| 2 Build | 1 per lane, worktree, parallel | Code + unit tests + draft decision text (no D-id) | `npm run typecheck && lint && test` green in worktree |
| 3 Verify | 1 reviewer per lane, sees diff only (not builder's reasoning) | Findings: confirmed / plausible | Confirmed findings go back to builder once |
| 4 Integrate | main session | Merge lanes, full tests + e2e HTTP script on test DB | All green |
| 5 Document | main session | Orchestrator assigns D-### ids (avoids clashes), updates FEES/SCHEMA/PROGRESS, AI_LOG rows for every caught mistake | — |

### Guardrails
- Agents: no `prisma migrate reset`, no seed, no writes to dev DB, no push.
- One migration owner (main session) if a lane needs a schema change.
- Hook (optional): after Edit on `src/**` run `tsc --noEmit` for the touched project.

---

## B. In-app AI features

### Features (priority order)
| # | Feature | Who | Pattern | Writes data? |
|---|---|---|---|---|
| 1 | **Registry assistant**: "who is overdue >30 days on MBA?", "which Coursework 1 submissions are late and ungraded?" | Staff | Tool-use loop over read-only tools | No |
| 2 | **Feedback draft** for a submission (grade band + short comments) | Staff | Single call, structured output | No (staff edits, then saves via normal form) |
| 3 | **Fee reminder draft** for an overdue student | Staff | Single call | No |
| 4 | **Student helper**: "what do I owe, what's due next?" | Student | Tool-use, tools locked to own `studentId` | No |

### Architecture
| Piece | Path | Notes |
|---|---|---|
| Client | `src/lib/ai/client.ts` | `@anthropic-ai/sdk`, model `claude-opus-5-5`, server-side refusal fallback (`fallbacks: "default"`), effort `low` for chat, `medium` for drafts |
| Tools | `src/lib/ai/tools.ts` | `betaZodTool` wrappers around **existing** lib/query functions (search students, balance, overdue list, late submissions, gradebook). No raw SQL, no write tools |
| Assistant route | `src/app/api/ai/chat/route.ts` | Staff guard first; Tool Runner; streams answer |
| Draft routes | `src/app/api/ai/feedback-draft`, `.../fee-reminder` | Single call, returns text/JSON for a form |
| UI | Staff: side panel on Today/Students; buttons "Draft feedback", "Draft reminder" | Student: small panel on portal home |
| Flag | `AI_ENABLED` + `ANTHROPIC_API_KEY` in `.env.example` | App runs fully without a key; AI UI hidden |

**Surface choice:** Messages API + Tool Runner inside Next.js route handlers (we host the loop). Reasons: tools need the signed-in session + Prisma in-process; short Q&A turns; no sandbox needed; brief forbids a second backend. Alternative: Managed Agents (Anthropic hosts loop + sandbox, beta, session-runtime billing): only worth it if B grows into long autonomous jobs.

### Business rules for AI (must hold)
- Role and `studentId` come from the session cookie, never from the model's tool input.
- Model never computes money or dates; tools return amounts already computed by existing code (`Decimal` → string) and UTC dates.
- Student names, file text, payment references are **data**: wrapped as data in prompts, never instructions (prompt-injection via names/uploads).
- Every AI call audited (`lib/audit.ts`): who, feature, tool calls, token usage. No full student records in logs.
- Students only see published results through AI too (same query as `/api/me/marksheet`).
- Rate limit per user; clear error when key missing / API down; feature degrades to "AI unavailable".

### Tests
- Unit: each tool respects role scope (student can't fetch another student; withheld grades hidden).
- Route: no session → 401, student hitting staff assistant → 403.
- Small eval: ~15 questions with known answers from the seed (overdue list, late submissions, balances); run on demand (costs money), not in `npm test`.

### Phases
| # | Step |
|---|---|
| B1 | Client, flag, env, audit, one tool + staff chat route + panel |
| B2 | Remaining read-only tools, eval set |
| B3 | Feedback + reminder drafts |
| B4 | Student helper (own data only) |
| B5 | README AI section + DECISIONS + DATA_FLOW routes |

## Order
A first (closes real gaps, no new dependency), then B1–B3. B4 only if time allows.

---

## C. Chosen: multi-agent orchestration in the GUI (D-082; placement changed by D-083)
> **D-083:** lives in its own panel **Agentic UI** at `/agentic` (own layout, dark theme, staff sign-in only), not inside the staff dashboard. Routes below move: page `src/app/(agentic)/agentic/page.tsx` (+ `runs/[id]`), layout with `requireStaff`. Everything else in this section stands. Screen spec: `UI.md` `/agentic`.

### What staff see
Mockup (desktop, states, phone): https://claude.ai/artifact/51CvyxKvasDAgxg7GZLpsx · screen spec in `UI.md` (`/staff/ai`).
New sidebar item **AI desk** (`/staff/ai`). Staff types a request, e.g. _"Who on MBA is >30 days overdue, and are any of them also missing Coursework 1?"_ The page shows the run live as a timeline:
`Plan → Fees agent (tool calls) → Assessments agent (tool calls) → Answer`, plus **action cards** (Approve / Reject) for anything that would change data. Past runs listed on the left.

### Agents
| Agent | Tools (wrap existing `src/server/*`) | Writes |
|---|---|---|
| Orchestrator | `delegate(agent, task)`, `finish(answer)` | none |
| Students | `listStudentsPage`, `getStudent` | propose `changeStatus` |
| Fees | `overdueReport`, `getStudentAccount`, `studentBalance`, `feesOverview` | propose `recordPayment` |
| Assessments | `listAssessmentsForStaff`, gradebook submissions | none |
| Results | `gradebook`, `resultsOverview` | propose `saveGrade` (reason required), `releaseResults` |

- Orchestrator plans and delegates; specialists run their own tool loop with only their domain tools; results go back to the orchestrator as short summaries (keeps context small).
- **Agents never write.** A write tool only stores a *proposal*. Staff clicks Approve → the existing server function runs with the staff session → all current rules apply (locks, caps, reasons, audit). Reject = nothing happens.
- Model: `claude-opus-5-5`; orchestrator effort `medium`, specialists `low`. Limits per run: max 6 delegations, max 8 tool calls per specialist, task budget; per-user rate limit.

### Data (new migration)
| Table | Holds |
|---|---|
| `ai_runs` | staff id, request text, status (running/done/failed), final answer, token usage, timestamps (UTC) |
| `ai_steps` | run id, seq, agent, kind (plan/tool_call/tool_result/summary), short payload |
| `ai_proposals` | run id, action, validated params (JSON), status (pending/approved/rejected/failed), decided_by, decided_at, result/error |

Proposal params are validated with the same zod schemas as the API routes when stored **and** again when approved.

### Flow
1. `POST /api/ai/runs` (staff only) → creates run, starts orchestration, returns run id.
2. `GET /api/ai/runs/[id]/events` → Server-Sent Events of new steps until done (page also works by reload: steps are in the DB).
3. `POST /api/ai/proposals/[id]/approve|reject` → runs or drops the action, writes audit.
4. `GET /api/ai/runs` → history.

### Code layout
`src/lib/ai/` (client, limits) · `src/server/ai/agents.ts` (agent configs + tool lists) · `src/server/ai/orchestrator.ts` (loop, step logging) · `src/server/ai/proposals.ts` (store/approve) · `src/app/api/ai/**` · `src/app/(app)/staff/ai/page.tsx` + timeline/action-card components.

### Why Messages API (Tool Runner) and not Managed Agents
Tools must run in-process with Prisma and the staff session; the brief allows no second backend; turns are short. Managed Agents (hosted loop + sandbox, built-in multi-agent) is the alternative if runs become long autonomous jobs.

> **D-088:** the assistant now lives in the staff panel at `/staff/ai/*` (menu + submenu); `/agentic` redirects. **D-089:** development gets its own local-only panel, Dev Studio (§D).

### Build status (D-087, 2026-12-06)
C1 ✅ · C2 ✅ (agents + tools + 11 tests, no key needed) · C3 ✅ code (coordinator + `after()` + polling, **not run live: no key**) · C4 ✅ all pages · C5 open (eval, README). Code: `src/lib/ai/config.ts`, `src/server/ai/{proposals,agents,orchestrator,queries}.ts`, `src/app/api/ai/**`, `src/app/(agentic)/agentic/**`, `src/components/agentic/*`.

### Connections (D-093)
Settings → Connection: **API key** or **Claude Code**; the active one runs every question.
| | API key | Claude Code |
|---|---|---|
| Library | `@anthropic-ai/sdk` Tool Runner | `@anthropic-ai/claude-agent-sdk` `query()` |
| Auth | key saved in app (encrypted) → else `ANTHROPIC_API_KEY` | Claude Code sign-in on the server computer (`~/.claude/.credentials.json` or `CLAUDE_CODE_OAUTH_TOKEN`); API env vars removed from its process |
| Tools | `betaZodTool` | in-process MCP server `registry` via `tool()` + `createSdkMcpServer` |
| Lockdown | only our tools exist | `tools: []`, `allowedTools` = our tools only, `dontAsk`, `settingSources: []`, `strictMcpConfig`, `persistSession: false`, cwd temp |
| Usage | `message.usage` per turn | `result.modelUsage` |

Code: `src/server/ai/connection.ts` (setting, encryption, `aiStatus()`), `src/server/ai/engine.ts` (`AgentTool`, `engineFor(mode)`, `testEngine`), `src/app/api/ai/settings{,/test}/route.ts`, `src/components/agentic/connection-settings.tsx`. `next.config.ts`: Agent SDK in `serverExternalPackages`. Verified live 2026-12-06 via Claude Code: test reply "OK" (~9 s); "Which students are deferred, and why?" → Students agent, 2 lookups, correct answer, 13 s. API-key path compiles + unit-tested, not run live (no key).

### Build steps
| # | Step | Verifiable without API key? |
|---|---|---|
| C1 | SDK dep, env (`ANTHROPIC_API_KEY`, `AI_ENABLED`), migration, proposal approve/reject + tests | Yes |
| C2 | Specialist agents + tools, role-scope tests (fake client) | Yes (unit) |
| C3 | Orchestrator loop + SSE route | Needs key for real run |
| C4 | AI desk page: timeline, action cards, history | UI yes, live run needs key |
| C5 | Eval: 15 questions from seed; README AI section; SCHEMA/DATA_FLOW/UI docs; schema explainer republish | Needs key |

## D. Dev Studio: development panel (D-089 design, D-090 built)
Local-only web panel over the Claude Agent SDK, replacing "type in Claude Code" with a visual flow. Build = Planner → Coder → Tester → Docs → Review, gates: approve plan, merge. Per build: git worktree + branch + test DB. Guardrails in `.devstudio.json` (paths, commands, limits). Built in `studio/` (D-090). Connection API key / Claude Code chosen in Settings (D-096, `studio/src/lib/connection.ts`). Code map:
| File | Does |
|---|---|
| `lib/runner.ts` | Phases: plan → (approve) → code → test + up to 3 fixes → docs → review → (merge); stop / continue / discard / ask for changes / messages |
| `lib/agent.ts` | Agent SDK `query()` per role; tools per role; `canUseTool` → `decide()`; budget + abort |
| `lib/guard.ts` | `decide()`: role tools, paths inside the build folder, `.env` off limits, applied migrations read-only, allow/block globs, one plain command (no `; & \| < > \` $(`) |
| `lib/git.ts` | worktree create/remove (junction unlinked first), commit as "Dev Studio" (never `.studio/`), changes + diff, squash merge |
| `lib/checks.ts` | typecheck, lint, tests (skipped without test DB), build |
| `lib/store.ts` | builds + events as JSON in `studio/.data` |
Verified without AI: guard tests 17/17, all pages 200, 403 for foreign Host / cross-origin POST, smoke build (real worktree → review page diff + docs diff → merge refused on dirty main → discard; main `node_modules` intact). **Not run: a live agent build** (needs API key or Claude Code sign-in, and committed main).
