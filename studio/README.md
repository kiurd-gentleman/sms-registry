# Dev Studio

Local-only development panel for SMS Registry (D-089, D-090 in `../docs/DECISIONS.md`). Describe a change; a planner, coder, tester and docs agent build it on their own branch; you approve the plan and merge.

```bash
npm --prefix studio install     # once
npm run studio                  # from the repo root → http://127.0.0.1:4100
```

Or with Docker, together with the app and the database: `docker compose up -d` from the repo root (D-138, see the main README). In Docker, set `GIT_USER_NAME`/`GIT_USER_EMAIL` and `ANTHROPIC_API_KEY` or `CLAUDE_CODE_OAUTH_TOKEN` in the repo's `.env`.

- **Claude access:** choose in Settings → Connection: **Claude Code** (your sign-in on this machine, no key) or **API key** (saved there encrypted, or `ANTHROPIC_API_KEY` in `studio/.env.local`). Stored in `studio/.data/connection.json`, never committed (D-096).
- **OpenAI Codex (optional, D-148):** a third connection. Add an OpenAI API key or Codex access token in Settings (saved to the repo's `.env`). Codex can't be checked before each action, so Studio checks every file it changed after each step against `.devstudio.json` and puts back anything not allowed; it runs with no network and writes only inside the build folder. There's no command allow-list for Codex, and spend isn't tracked in dollars.
- **Test database (optional):** `STUDIO_TEST_DATABASE_URL` in `studio/.env.local`, a throwaway database. Without it, DB tests are skipped and migrations can't run.
- **Guardrails:** `../.devstudio.json` (which files agents may edit and which commands they may run, plus limits). Agents can't edit it.
- Builds start from the **last commit** of `main`; merging needs a clean `main`. Studio never pushes.
- Tests: `npm --prefix studio test`.
