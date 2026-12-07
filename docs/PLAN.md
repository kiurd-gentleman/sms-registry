# Plan

## Brief (summary of PDF)
Registry module, 7 working days, GitHub repo + README. AI use encouraged, must document it.
1. **Enrolment**: name, email, DOB, programme, academic year, status (Enrolled/Deferred/Withdrawn/Completed); auto ID `SMS-2025-0001`; search/filter by name, ID, programme, status.
2. **Fees**: fee per programme; payments (amount, date, reference); live balance; overdue flag on dashboard.
3. **Submissions**: staff create assessment (title, module, deadline); student uploads PDF/DOCX; one per student per assessment; resubmit before deadline; late accepted + flagged.
4. **Results**: grade 0–100; Pass ≥40, Merit ≥60, Distinction ≥70; publish/withhold per student; students see only published.
- Submit: README (run steps, .env vars, AI section), seed (≥5 students, 2 programmes, fees, grades), Staff/Student views.

## Scoring
Stakeholder understanding 30% · Edge cases 30% · Technical quality 25% · AI usage 15%.
→ 60% is judgment: document every decision (`DECISIONS.md`) and put it at the top of the README.

## Phases
| # | Phase | Who |
|---|---|---|
| 1 | Schema + business rules + scaffold | User decides, Claude assists |
| 2 | Build 4 modules in parallel (git worktrees) | Orchestrated agents |
| 3 | Integrate: "Today" dashboard, role toggle, story-telling seed | 1 agent |
| 4 | Cross-review vs brief + technical review + tests | 2 agents |
| 5 | Fixes, README, AI log, deploy, demo video | Claude + user |

## "Surprise" extras (in priority order, only after core works)
1. Live deployment link (Vercel + Neon/Supabase)
2. "Today" action dashboard (overdue, late to grade, ready to publish)
3. Student ledger with reversals + audit log
4. AI usage table with caught mistakes
5. Seed with one student per edge case + short Loom video
Also: overdue aging buckets, bulk publish with preview, auto-withhold on overdue fees (toggle), focused tests, docker-compose + `npm run setup`.
