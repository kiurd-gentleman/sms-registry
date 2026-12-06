"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { btn, input } from "./styles";

const AREAS = ["Students", "Fees", "Assessments", "Results", "Auth", "Staff panel", "Student panel", "API", "Database"];

export function NewBuildForm({ ready }: { ready: boolean }) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [areas, setAreas] = useState<string[]>([]);
  const [done, setDone] = useState("");
  const [allowMigration, setMig] = useState(false);
  const [includeUi, setUi] = useState(true);
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  const toggle = (a: string) => setAreas((x) => (x.includes(a) ? x.filter((y) => y !== a) : [...x, a]));
  const label = "mb-1.5 block text-[13px] font-semibold";
  const hint = "mt-1 text-xs text-muted";

  return (
    <form className="flex flex-col gap-5" onSubmit={(e) => {
      e.preventDefault();
      setErr("");
      start(async () => {
        const r = await fetch("/api/builds", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({
          title, description, areas, allowMigration, includeUi,
          doneWhen: done.split("\n").map((s) => s.replace(/^[-*•]\s*/, "").trim()).filter((s) => s.length >= 3),
        }) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) return setErr(j.error ?? "Could not start the build");
        router.push(`/builds/${j.id}`);
      });
    }}>
      <div>
        <label htmlFor="t" className={label}>What should be built?</label>
        <input id="t" className={input} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Add a late-payment reminder list to the fees page" required minLength={3} maxLength={80} />
        <p className={hint}>A short title. It becomes the branch name.</p>
      </div>
      <div>
        <label htmlFor="d" className={label}>Describe it</label>
        <textarea id="d" className={input} rows={6} value={description} onChange={(e) => setDescription(e.target.value)} required minLength={10}
          placeholder="Who uses it, what they see, what rules apply. The planner reads docs/ first, so mention decisions (D-###) if they matter." />
      </div>
      <fieldset>
        <legend className={label}>Areas it touches <span className="font-normal text-muted">(optional)</span></legend>
        <div className="flex flex-wrap gap-2">
          {AREAS.map((a) => (
            <button key={a} type="button" aria-pressed={areas.includes(a)} onClick={() => toggle(a)}
              className={`h-8 rounded-full border px-3 text-[13px] ${areas.includes(a) ? "border-accent bg-accent-soft text-accent" : "border-line2 text-muted hover:text-text"}`}>{a}</button>
          ))}
        </div>
      </fieldset>
      <div>
        <label htmlFor="dw" className={label}>Done when <span className="font-normal text-muted">(one per line)</span></label>
        <textarea id="dw" className={`${input} font-mono text-[13px]`} rows={4} value={done} onChange={(e) => setDone(e.target.value)}
          placeholder={"- Staff see students with an overdue installment\n- A test covers the overdue rule"} />
        <p className={hint}>The tester checks each line. Typecheck, lint, tests and build always run.</p>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <label className="flex items-start gap-2.5 rounded-lg border border-line p-3">
          <input type="checkbox" className="mt-0.5 size-4 accent-[var(--accent)]" checked={allowMigration} onChange={(e) => setMig(e.target.checked)} />
          <span><span className="block text-[13px] font-semibold">May change the database</span><span className="text-xs text-muted">Adds a new Prisma migration. Old migrations are never edited. Needs a test database to run it.</span></span>
        </label>
        <label className="flex items-start gap-2.5 rounded-lg border border-line p-3">
          <input type="checkbox" className="mt-0.5 size-4 accent-[var(--accent)]" checked={includeUi} onChange={(e) => setUi(e.target.checked)} />
          <span><span className="block text-[13px] font-semibold">Includes screens</span><span className="text-xs text-muted">The coder follows the existing staff/student panel components and docs/UI.md.</span></span>
        </label>
      </div>
      {err && <p role="alert" className="rounded-lg bg-bad-soft px-3 py-2 text-[13px] text-bad">{err}</p>}
      <div className="flex items-center gap-3">
        <button className={btn.primary} disabled={pending || !ready}>{pending ? "Starting…" : "Start with a plan"}</button>
        <span className="text-xs text-muted">Nothing is coded until you approve the plan.</span>
      </div>
    </form>
  );
}
