import fs from "node:fs";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionButton, TextAction } from "@/components/actions";
import { Live } from "@/components/live";
import { Card, CheckList, EventRow, Page, PhaseBar, StatusPill, btn } from "@/components/ui";
import { guardrails } from "@/lib/config";
import { changes } from "@/lib/git";
import { ago, usd } from "@/lib/meta";
import { isInterrupted, isRunning } from "@/lib/runner";
import { getBuild, getEvents, isActive, workMinutes } from "@/lib/store";

export async function generateMetadata(p: PageProps<"/builds/[id]">) {
  return { title: getBuild((await p.params).id)?.title ?? "Build" };
}

export default async function BuildPage(p: PageProps<"/builds/[id]">) {
  const b = getBuild((await p.params).id);
  if (!b) notFound();
  const events = getEvents(b.id).reverse();
  const running = isRunning(b.id);
  const interrupted = isInterrupted(b);
  const files = b.baseSha && fs.existsSync(b.worktree) ? await changes(b.worktree, b.baseSha).catch(() => []) : [];
  const l = guardrails().limits;
  const minutes = Math.round(workMinutes(b, running)); // agent working time only (D-095)
  const closed = b.status === "merged" || b.status === "discarded";
  const bar = (v: number, max: number) => <span className="mt-1 block h-1.5 rounded-full bg-line"><span className={`block h-full rounded-full ${v / max > 0.85 ? "bg-warn" : "bg-accent"}`} style={{ width: `${Math.min(100, (v / max) * 100)}%` }} /></span>;

  return (
    <Page
      crumbs={<><Link href="/" className="hover:text-text">Builds</Link> / <span className="font-mono">{b.slug}</span></>}
      title={b.title}
      sub={<span className="flex flex-wrap items-center gap-2"><StatusPill b={b} interrupted={interrupted} /><span className="font-mono text-xs">{b.branch}</span><span className="text-xs">· started {ago(b.createdAt)}</span></span>}
      actions={<div className="flex flex-wrap gap-2">
        {b.status === "review" && <Link href={`/builds/${b.id}/review`} className={btn.primary}>Review & merge</Link>}
        {running && <ActionButton id={b.id} action="stop" label="Stop" kind="danger" />}
        {!running && (interrupted || b.status === "stopped" || b.status === "failed") && b.phase !== "review" && <ActionButton id={b.id} action="resume" label="Continue" kind="primary" />}
        {!running && b.status === "review" && b.checks.some((c) => c.ok === false) && <ActionButton id={b.id} action="recheck" label="Re-run checks" />}
        {!closed && <ActionButton id={b.id} action="discard" label="Discard" kind="danger" confirm="Deletes the branch and its folder. The work is lost." />}
      </div>}>
      <Live active={isActive(b.status) || running} />

      {interrupted && <p role="status" className="mb-4 rounded-xl border border-warn/40 bg-warn-soft px-4 py-3 text-[13px] text-warn">Dev Studio was restarted while this build was {b.status}. Nothing is running now. Press <b>Continue</b> to pick up from the {b.phase} phase.</p>}
      {b.error && !running && !closed && <p role="alert" className="mb-4 rounded-xl border border-bad/40 bg-bad-soft px-4 py-3 text-[13px] text-bad">{b.error}</p>}
      {b.status === "merged" && <p className="mb-4 rounded-xl bg-ok-soft px-4 py-3 text-[13px] text-ok">Merged into main as <span className="font-mono">{b.mergedSha}</span>. The build folder and branch were removed.</p>}

      <Card className="mb-5"><PhaseBar b={b} labels /></Card>

      <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
        <div className="flex min-w-0 flex-col gap-5">
          {b.plan && (
            <Card title="Plan" right={b.status === "awaiting_plan" ? <span className="text-xs font-semibold text-warn">Waiting for your OK</span> : <span className="text-xs text-muted">approved</span>}>
              <pre className="font-sans text-[13px] leading-relaxed whitespace-pre-wrap">{b.plan}</pre>
              {b.planNote && <p className="mt-3 text-xs text-muted">Your note: “{b.planNote}”</p>}
              {b.status === "awaiting_plan" && !running && (
                <div className="mt-4 grid gap-4 border-t border-line pt-4 md:grid-cols-2">
                  <div className="flex flex-col gap-2">
                    <ActionButton id={b.id} action="approve" label="Approve plan & start coding" kind="primary" />
                    <p className="text-xs text-muted">The coder starts on branch <span className="font-mono">{b.branch}</span>.</p>
                  </div>
                  <TextAction id={b.id} action="replan" label="Ask for a different plan" placeholder="What should change in the plan?" rows={2} />
                </div>
              )}
            </Card>
          )}
          {b.status === "planning" && !b.plan && <Card title="Plan"><p className="text-muted"><span className="pulse mr-2 inline-block size-2 rounded-full bg-run" />The planner is reading the code and docs…</p></Card>}

          <Card title={`Activity · ${events.length}`} right={running ? <span className="flex items-center gap-1.5 text-xs text-run"><span className="pulse size-1.5 rounded-full bg-run" />live</span> : undefined}>
            {events.length ? <ul className="-my-2 divide-y divide-line">{events.map((e, i) => <EventRow key={i} e={e} />)}</ul> : <p className="text-muted">No activity yet.</p>}
          </Card>
        </div>

        <div className="flex flex-col gap-5 self-start">
          {!closed && (
            <Card title="Message the agents">
              <TextAction id={b.id} action="message" label="Send" placeholder="e.g. Use the existing Money formatter in src/lib/format.ts" rows={2} />
              <p className="mt-2 text-xs text-muted">Handed to the next agent that starts.{b.pendingMessages.length ? ` ${b.pendingMessages.length} waiting.` : ""}</p>
            </Card>
          )}
          <Card title="Limits">
            <div className="flex flex-col gap-3 text-[13px]">
              <div><div className="flex justify-between"><span className="text-muted">Time</span><span>{minutes} / {l.minutes} min</span></div>{bar(minutes, l.minutes)}</div>
              <div><div className="flex justify-between"><span className="text-muted">Spend</span><span>{usd(b.costUsd)} / {usd(l.costUsd)}</span></div>{bar(b.costUsd, l.costUsd)}</div>
              <div className="flex justify-between"><span className="text-muted">Fix attempts</span><span>{b.fixAttempts} / {l.fixAttempts}</span></div>
            </div>
          </Card>
          {b.checks.length > 0 && <Card title="Checks"><CheckList checks={b.checks} /></Card>}
          <Card title={`Files changed · ${files.length}`}>
            {files.length ? (
              <ul className="flex flex-col gap-1 font-mono text-xs">
                {files.slice(0, 30).map((f) => (
                  <li key={f.path} className="flex gap-2"><span className="w-3 text-muted">{f.status}</span><span className="min-w-0 flex-1 truncate" title={f.path}>{f.path}</span><span className="text-add-fg">+{f.add}</span><span className="text-del-fg">−{f.del}</span></li>
                ))}
              </ul>
            ) : <p className="text-muted">None yet.</p>}
          </Card>
          <Card title="The request">
            <p className="text-[13px] whitespace-pre-wrap">{b.description}</p>
            {b.doneWhen.length > 0 && <ul className="mt-3 list-disc pl-5 text-[13px] text-muted">{b.doneWhen.map((d) => <li key={d}>{d}</li>)}</ul>}
          </Card>
        </div>
      </div>
    </Page>
  );
}
