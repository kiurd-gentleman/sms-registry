import { Card, Page } from "@/components/ui";
import { REPO_DIR, docsDir, guardrails, testDatabaseUrl, worktreesDir } from "@/lib/config";
import { aiStatus, connectionView } from "@/lib/connection";
import { ConnectionSettings } from "@/components/connection";

export const metadata = { title: "Settings & guardrails" };

const mask = (url: string) => url.replace(/\/\/([^:@/]+):([^@/]+)@/, "//$1:••••@");

function Globs({ items, tone }: { items: string[]; tone: "ok" | "bad" }) {
  return <ul className="flex flex-wrap gap-1.5">{items.map((g) => <li key={g} className={`rounded-md px-2 py-0.5 font-mono text-xs ${tone === "ok" ? "bg-ok-soft text-ok" : "bg-bad-soft text-bad"}`}>{g}</li>)}</ul>;
}

export const dynamic = "force-dynamic";

export default function Settings() {
  const g = guardrails();
  const db = testDatabaseUrl();
  const ai = aiStatus();
  const row = (k: string, v: React.ReactNode) => <div className="flex flex-wrap justify-between gap-2 py-2"><span className="text-muted">{k}</span><span className="font-mono text-xs break-all">{v}</span></div>;
  return (
    <Page title="Settings & guardrails" sub={<>Read from <span className="font-mono">.devstudio.json</span> at the repo root on every build. Edit that file to change them; agents can’t.</>}>
      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Where things are">
          <div className="divide-y divide-line text-[13px]">
            {row("Repository", REPO_DIR)}{row("Base branch", g.baseBranch)}{row("Build folders", worktreesDir())}{row("Docs", docsDir())}
          </div>
        </Card>
        <Card title="Models & limits">
          <div className="divide-y divide-line text-[13px]">
            {row("Model", g.model)}{row("Builds at once", g.maxBuildsAtOnce)}{row("Time per build", `${g.limits.minutes} min`)}{row("Spend per build", `$${g.limits.costUsd}`)}{row("Fix attempts", g.limits.fixAttempts)}
          </div>
        </Card>
        <Card title="Test database">
          {db ? <p className="font-mono text-xs break-all">{mask(db)}</p> : (
            <p className="text-[13px] text-warn">Not set. Builds run typecheck, lint and build, but skip database tests and can’t run migrations. Set <span className="font-mono">STUDIO_TEST_DATABASE_URL</span> in <span className="font-mono">studio/.env.local</span> to a separate, throwaway database.</p>
          )}
          <p className="mt-2 text-xs text-muted">Builds never get the real DATABASE_URL.</p>
        </Card>
        <Card title="Connection" className="lg:col-span-2" right={<span className={`text-xs font-medium ${ai.ready ? "text-ok" : "text-warn"}`}>● {ai.how}</span>}>
          <ConnectionSettings initial={connectionView()} />
        </Card>
        <Card title="Agents may edit" className="lg:col-span-2">
          <div className="flex flex-col gap-3"><Globs items={g.edit.allow} tone="ok" /><div className="text-xs text-muted">Never, even if allowed above:</div><Globs items={g.edit.block} tone="bad" /></div>
          <p className="mt-3 text-xs text-muted">Already-applied migrations are always read-only. The docs agent may only edit <span className="font-mono">.studio/docs/</span> and README.</p>
        </Card>
        <Card title="Agents may run" className="lg:col-span-2">
          <div className="flex flex-col gap-3">
            <Globs items={g.commands.allow} tone="ok" />
            <div className="text-xs text-muted">Only with a test database:</div><Globs items={g.commands.allowWithTestDb} tone="ok" />
            <div className="text-xs text-muted">Always refused:</div><Globs items={g.commands.block} tone="bad" />
          </div>
          <p className="mt-3 text-xs text-muted">Commands with <span className="font-mono">; &amp; | &lt; &gt; ` $(</span> are refused, so an allowed command can’t be chained to another. Agents never commit, merge or push; Studio does the git work.</p>
        </Card>
      </div>
    </Page>
  );
}
