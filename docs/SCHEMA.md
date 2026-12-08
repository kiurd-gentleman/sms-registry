# Schema (summary)
**Status: DRAFT v2 ("smart" pass) — awaiting user approval. Not yet validated (`prisma validate`) or migrated.**
Full files (read only for DB work): `docs/schema-draft/schema.prisma` · `docs/schema-draft/constraints.sql`.
Visual explainer: `docs/schema-explainer.html` (published, link in CLAUDE.md). Source: Fable 5.2 v1 → Opus 5.5 v2.

## Design principle (README line)
Store facts, calculate everything else; every table earns its place; the database refuses bad data even if the app has a bug.

## Models (14)
| Area | Models |
|---|---|
| Reference | `Programme`, `AcademicYear` (startYear drives ID) |
| Enrolment | `Student`, `StudentNumberSequence` (per-year counter) |
| Fees | `ProgrammeFee` (price list), `FeeAssignment` (base − discount = net), `Installment` (dueDate, cancellable), `Payment` (append-only, PAYMENT/REVERSAL) |
| Coursework | `Module` (→ Programme), `Assessment` (deadline + closesAt), `Submission` (1 per student×assessment), `SubmissionVersion` (immutable uploads) |
| Results | `Grade` (int mark or NON_SUBMISSION; DRAFT/PUBLISHED/WITHHELD; `version` lock) |
| Audit | `AuditLog` (polymorphic, append-only), `StaffUser` (who did it; no roles) |

## Agentic UI tables (D-082, D-087; migration `20261206121328_agentic_ui`)
| Table | Holds | Notes |
|---|---|---|
| `ai_runs` | staff, question (typed text only), `follow_up_of_id` (earlier task, SET NULL; D-094), status RUNNING/DONE/FAILED, answer, error, token counts, times | cascade-deletes steps + proposals |
| `ai_steps` | run, seq (unique per run), agent, kind handoff/lookup/finding/proposal/error, plain text | progress on Task page |
| `ai_proposals` | run, agent, action, validated params JSON, student (SET NULL), summary/why/before/after, status PENDING/APPROVED/REJECTED/FAILED, decided by/at, reason, result | Activity log = decided rows; approval audit in `audit_log` (entity `AiProposal`) |

## App settings (D-093; migration `20261206152811_app_settings`)
| Table | Holds | Notes |
|---|---|---|
| `app_settings` | `key` (PK, varchar 64), `value` JSONB, `updated_at`, `updated_by_id` (staff uuid, no FK) | Key `ai` = `{mode: "api"\|"claude_code", apiKeyEnc?, apiKeyLast4?}`. Key encrypted AES-256-GCM (HKDF from `SESSION_SECRET`); rotating the secret makes it unreadable → "save it again". Changes audited in `audit_logs` (entity `app_setting`) |

## v2 changes vs v1
| Cut | Why |
|---|---|
| `AppSetting` | Auto-withhold replaced by publish-screen warning (D-021) |
| `StaffRole` enum | Brief needs Staff vs Student only; roles = unused complexity |
| `Submission.currentVersionNo` | Derivable (max version) — don't store what you can compute |

| Added | Why it impresses |
|---|---|
| `Grade.version` optimistic lock | Two markers can't silently overwrite each other → 409 |
| ~~`UNIQUE(submission_id, sha256)`~~ dropped (D-080) | Now a plain index. Going back to an earlier file is allowed; only a copy of the **latest** version is refused, in the app |
| Status state-machine trigger | ENROLLED→DEFERRED/WITHDRAWN/COMPLETED; DEFERRED→ENROLLED/WITHDRAWN; WITHDRAWN, COMPLETED final |
| `classify()` SQL function + `v_grade_results` | Classification defined once, in the DB; filterable ("all Distinctions") |
| `v_student_marksheet` view | Student UI reads only this view → drafts cannot leak by construction; withheld rows have no mark |

## Key logic
- **Student ID**: `INSERT … ON CONFLICT (year) DO UPDATE SET last_value = last_value+1 RETURNING` inside the create transaction → `SMS-<startYear>-<0000>`; same transaction creates FeeAssignment + Installments + audit row.
- **Balance** = Σ active installments − Σ PAYMENT + Σ REVERSAL (negative = credit). Never stored.
- **Overdue** = installment uncovered (payments applied oldest-due-first) and dueDate < as_of and the student isn't Deferred (D-154, migration `20261208120000_deferred_not_overdue`) → `installment_status(as_of)`, aging 0–30/31–60/60+.
- **Submission window**: ≤ deadline resubmit freely · deadline–closesAt one late only if none exists · > closesAt 409. Late derived.
- **Results**: staff read `v_grade_results`, students read `v_student_marksheet`. Change after publish → reason + AuditLog.
- **DB-enforced**: CHECKs, unique keys, append-only triggers (payments, submission_versions, audit_logs), status trigger, pg_trgm search.

## Open points
- Currency & timezone (D-024 ✅): env config; overdue via `installment_status(as_of date)` function (replaced the view, no hard-coded timezone).
- Reversal rows need own `reference` (e.g. `REV-<original>`).
- Views read via `$queryRaw` (or Prisma `views` preview feature).
- Validate + migrate before trusting.

## Seed must include (edge-case story)
Students 45 and 75 days overdue · one in credit · reversed payment · Withdrawn with cancelled installments · Deferred · late submission · resubmission history · identical re-upload rejected · NON_SUBMISSION · withheld (fees) · grades 39/40/60/70 · grade added after publish (DRAFT) · grade changed after publish (audit row).
