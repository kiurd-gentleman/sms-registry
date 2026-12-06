import Link from "next/link";
import { RunHealth } from "@/components/actions";
import { Live } from "@/components/live";
import { BuildRow, Card, Empty, Page, btn } from "@/components/ui";
import { latestDecision, migrationCount, readHealth } from "@/lib/health";
import { ago } from "@/lib/meta";
import { isInterrupted, repoState } from "@/lib/runner";
import { isActive, listBuilds } from "@/lib/store";

export default async function Builds() {
  const builds = listBuilds();
  const repo = await repoState().catch(() => null);
  const health = readHealth();
  const open = builds.filter((b) => !["review", "merged", "discarded"].includes(b.status));
  const review = builds.filter((b) => b.status === "review");
  const merged = builds.filter((b) => b.status === "merged").slice(0, 5);
  const tile = "rounded-xl border border-line bg-panel px-4 py-3";

  return (
    <Page title="Builds" sub="Describe a change, approve the plan, review the result. Agents do the rest on their own branch."
      actions={<Link href="/new" className={btn.primary}>+ New build</Link>}>
      <Live active={builds.some((b) => isActive(b.status))} />

      {repo && repo.dirty > 0 && (
        <div role="status" className="mb-4 rounded-xl border border-warn/40 bg-warn-soft px-4 py-3 text-[13px] text-warn">
          <b>main has {repo.dirty} uncommitted change{repo.dirty > 1 ? "s" : ""}.</b> New builds start from the last commit ({repo.sha}), so they won’t see that work, and merging is blocked until main is clean. Commit first.
        </div>
      )}

      <section aria-label="Repo health" className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {(health?.checks ?? [{ name: "Typecheck" }, { name: "Lint" }, { name: "Tests" }].map((c) => ({ ...c, ok: null, summary: "Not run" }))).map((c) => (
          <div key={c.name} className={tile}>
            <div className="text-xs text-muted">{c.name}</div>
            <div className={`mt-0.5 text-lg font-semibold ${c.ok === true ? "text-ok" : c.ok === false ? "text-bad" : "text-faint"}`}>{c.summary}</div>
          </div>
        ))}
        <div className={tile}><div className="text-xs text-muted">Migrations</div><div className="mt-0.5 text-lg font-semibold">{migrationCount()}</div></div>
        <div className={tile}><div className="text-xs text-muted">Latest decision</div><div className="mt-0.5 font-mono text-lg font-semibold">{latestDecision()}</div></div>
      </section>
      <div className="-mt-3 mb-6 flex items-center gap-3 text-xs text-muted">
        <span>{health ? `Checked on main ${ago(health.at)}` : "Checks on main haven’t been run yet"}</span>
        <RunHealth />
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <div className="flex flex-col gap-5">
          <Card title={`In progress · ${open.length}`}>
            <div className="-m-4 divide-y divide-line">
              {open.length ? open.map((b) => <BuildRow key={b.id} b={b} interrupted={isInterrupted(b)} />) : <Empty>Nothing running. <Link href="/new" className="text-accent underline">Start a build</Link>.</Empty>}
            </div>
          </Card>
          <Card title={`Ready for review · ${review.length}`}>
            <div className="-m-4 divide-y divide-line">
              {review.length ? review.map((b) => <BuildRow key={b.id} b={b} href={`/builds/${b.id}/review`} />) : <Empty>Nothing waiting for you.</Empty>}
            </div>
          </Card>
          <Card title="Recently merged" right={<Link href="/history" className="text-xs text-accent">All history →</Link>}>
            <div className="-m-4 divide-y divide-line">
              {merged.length ? merged.map((b) => <BuildRow key={b.id} b={b} />) : <Empty>No merges yet.</Empty>}
            </div>
          </Card>
        </div>
        <Card title="How a build works" className="self-start">
          <ol className="flex flex-col gap-3 text-[13px]">
            {[
              ["Plan", "The planner reads the code and docs/ and writes a plan. Read-only.", "text-pl"],
              ["You approve", "Nothing is coded until you OK the plan or ask for a different one.", "text-warn"],
              ["Code", "The coder edits only allowed files on its own branch, in its own folder.", "text-co"],
              ["Test", "Typecheck, lint, tests, build. Up to 3 fix attempts.", "text-te"],
              ["Docs", "Decisions, progress and logic docs are updated.", "text-dc"],
              ["You merge", "Read the diff and merge into main. Studio never pushes.", "text-ok"],
            ].map(([h, t, c], i) => (
              <li key={h} className="flex gap-3"><span className={`font-mono font-bold ${c}`}>{i + 1}</span><span><b>{h}.</b> <span className="text-muted">{t}</span></span></li>
            ))}
          </ol>
        </Card>
      </div>
    </Page>
  );
}
