import { NewBuildForm } from "@/components/new-form";
import { Card, Page } from "@/components/ui";
import { guardrails } from "@/lib/config";
import { aiStatus } from "@/lib/connection";
import { isRunning } from "@/lib/runner";
import { listBuilds } from "@/lib/store";

export const metadata = { title: "New build" };

export default function NewBuild() {
  const g = guardrails();
  const running = listBuilds().filter((b) => isRunning(b.id)).length;
  const full = running >= g.maxBuildsAtOnce;
  const ai = aiStatus();
  return (
    <Page crumbs="Builds / New build" title="New build" sub="Say what you want. You’ll see a plan before any code is written.">
      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <Card><NewBuildForm ready={!full} /></Card>
        <div className="flex flex-col gap-4 self-start">
          {full && <p role="status" className="rounded-xl bg-warn-soft px-4 py-3 text-[13px] text-warn">{running} builds are running (limit {g.maxBuildsAtOnce}). Wait for one to finish.</p>}
          <Card title="Limits for every build">
            <ul className="flex flex-col gap-1.5 text-[13px]">
              <li className="flex justify-between"><span className="text-muted">Time</span><span>{g.limits.minutes} min</span></li>
              <li className="flex justify-between"><span className="text-muted">Spend</span><span>${g.limits.costUsd}</span></li>
              <li className="flex justify-between"><span className="text-muted">Fix attempts</span><span>{g.limits.fixAttempts}</span></li>
              <li className="flex justify-between"><span className="text-muted">Model</span><span className="font-mono text-xs">{g.model}</span></li>
            </ul>
            <p className="mt-3 text-xs text-muted">When a limit is hit the build pauses and asks you. Change these in <span className="font-mono">.devstudio.json</span>.</p>
          </Card>
          <Card title="Claude access"><p className="text-[13px] text-muted">{ai.how}</p></Card>
        </div>
      </div>
    </Page>
  );
}
