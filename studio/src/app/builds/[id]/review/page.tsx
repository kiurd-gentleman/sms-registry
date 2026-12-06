import fs from "node:fs";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ActionButton, MergeBox, TextAction } from "@/components/actions";
import { Card, CheckList, Page, StatusPill } from "@/components/ui";
import { changes, docChanges, fileDiff, type FileChange } from "@/lib/git";
import { usd } from "@/lib/meta";
import { repoState } from "@/lib/runner";
import { checksPass } from "@/lib/checks";
import { getBuild } from "@/lib/store";

export const metadata = { title: "Review" };

/** Things worth a second look, from the file paths alone. */
function risks(files: FileChange[]) {
  const out: { level: "high" | "med"; text: string }[] = [];
  const any = (re: RegExp) => files.filter((f) => re.test(f.path));
  const mig = any(/^prisma\/migrations\//);
  if (mig.length) out.push({ level: "high", text: `Database migration (${mig.length} file${mig.length > 1 ? "s" : ""}). Read the SQL; it runs on the real database on deploy.` });
  if (any(/^prisma\/schema\.prisma$/).length && !mig.length) out.push({ level: "high", text: "schema.prisma changed without a migration." });
  if (any(/(fee|payment|installment|balance|money)/i).length) out.push({ level: "med", text: "Touches money logic. Check Decimal use and rounding." });
  if (any(/(auth|session|proxy|password|guard)/i).length) out.push({ level: "high", text: "Touches sign-in or access checks." });
  if (!any(/^tests\//).length) out.push({ level: "med", text: "No test files changed." });
  if (files.reduce((n, f) => n + f.add + f.del, 0) > 800) out.push({ level: "med", text: "Large change (800+ lines). Consider asking for it in smaller parts." });
  return out;
}

const lineCls = (l: string) =>
  l.startsWith("+") && !l.startsWith("+++") ? "bg-add-bg text-add-fg" : l.startsWith("-") && !l.startsWith("---") ? "bg-del-bg text-del-fg" : l.startsWith("@@") ? "text-run" : "text-muted";

export default async function Review(p: PageProps<"/builds/[id]/review">) {
  const { id } = await p.params;
  const sp = await p.searchParams;
  const b = getBuild(id);
  if (!b) notFound();
  // While agents work (e.g. right after "Ask for changes"), the live steps are on the build page, not here (D-101).
  if (["planning", "awaiting_plan", "coding", "testing", "documenting"].includes(b.status)) redirect(`/builds/${b.id}`);
  const has = !!b.baseSha && fs.existsSync(b.worktree);
  const files = has ? await changes(b.worktree, b.baseSha!).catch(() => []) : [];
  const pick = typeof sp.file === "string" && files.some((f) => f.path === sp.file) ? sp.file : files[0]?.path;
  const diff = has && pick ? (await fileDiff(b.worktree, b.baseSha!, pick).catch(() => "")).split("\n").slice(4) : [];
  const docs = has ? docChanges(b.worktree) : [];
  const repo = await repoState().catch(() => null);
  const pass = checksPass(b.checks);
  const why = b.status !== "review" ? "Only a build in review can be merged."
    : !pass ? "Checks are failing. Ask for changes first."
    : repo && repo.dirty ? `main has ${repo.dirty} uncommitted change(s). Commit them first.`
    : repo && !repo.onBase ? `The main checkout is on ${repo.branch}, not ${repo.baseBranch}.` : undefined;
  const r = risks(files);
  const add = files.reduce((n, f) => n + f.add, 0), del = files.reduce((n, f) => n + f.del, 0);

  return (
    <Page
      crumbs={<><Link href="/" className="hover:text-text">Builds</Link> / <Link href={`/builds/${b.id}`} className="font-mono hover:text-text">{b.slug}</Link> / Review</>}
      title={`Review: ${b.title}`}
      sub={<span className="flex flex-wrap items-center gap-2"><StatusPill b={b} /><span className="text-xs">{files.length} files · <span className="text-add-fg">+{add}</span> <span className="text-del-fg">−{del}</span> · {usd(b.costUsd)} spent</span></span>}>
      <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
        <div className="flex min-w-0 flex-col gap-5">
          {b.summary && <Card title="What the coder says"><pre className="font-sans text-[13px] leading-relaxed whitespace-pre-wrap">{b.summary}</pre></Card>}
          <Card title="Changes">
            {!has ? <p className="text-muted">The build folder no longer exists.</p> : !files.length ? <p className="text-muted">No file changes.</p> : (
              <div className="-m-4 grid md:grid-cols-[240px_1fr]">
                <ul className="max-h-[560px] overflow-auto border-line py-2 font-mono text-xs max-md:border-b md:border-r">
                  {files.map((f) => (
                    <li key={f.path}>
                      <Link href={`?file=${encodeURIComponent(f.path)}`} scroll={false} aria-current={f.path === pick ? "true" : undefined}
                        className={`flex gap-2 px-3 py-1.5 ${f.path === pick ? "bg-raised text-text" : "text-muted hover:text-text"}`}>
                        <span className="min-w-0 flex-1 truncate" title={f.path}>{f.path}</span><span className="text-add-fg">+{f.add}</span><span className="text-del-fg">−{f.del}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
                <div className="min-w-0">
                  <div className="border-b border-line px-3 py-2 font-mono text-xs">{pick}</div>
                  <pre className="max-h-[520px] overflow-auto bg-code py-2 font-mono text-xs leading-5">
                    {diff.length ? diff.map((l, i) => <div key={i} className={`px-3 ${lineCls(l)}`}>{l || " "}</div>) : <div className="px-3 text-muted">No text diff (binary or empty).</div>}
                  </pre>
                </div>
              </div>
            )}
          </Card>
          <Card title={`Docs changes · ${docs.length}`}>
            {docs.length ? (
              <ul className="flex flex-col gap-3">
                {docs.map((d) => (
                  <li key={d.file}>
                    <div className="mb-1 font-mono text-xs font-semibold">docs/{d.file} <span className="font-normal text-muted">· {d.addedCount} new line{d.addedCount === 1 ? "" : "s"}</span></div>
                    <pre className="max-h-40 overflow-auto rounded-md bg-add-bg p-2 font-mono text-xs whitespace-pre-wrap text-add-fg">{d.added.join("\n")}</pre>
                  </li>
                ))}
              </ul>
            ) : <p className="text-muted">No docs changed. Every decision should land in docs/DECISIONS.md, so ask for changes if this is a new rule.</p>}
          </Card>
        </div>

        <div className="flex flex-col gap-5 self-start">
          <Card title="Merge"><MergeBox id={b.id} canMerge={!why} why={why} /></Card>
          <Card title="Checks"><CheckList checks={b.checks} /></Card>
          <Card title={`Worth a second look · ${r.length}`}>
            {r.length ? <ul className="flex flex-col gap-2 text-[13px]">{r.map((x) => <li key={x.text} className="flex gap-2"><span aria-hidden className={x.level === "high" ? "text-bad" : "text-warn"}>●</span><span>{x.text}</span></li>)}</ul> : <p className="text-muted">Nothing flagged.</p>}
          </Card>
          {b.status === "review" && (
            <Card title="Not right yet?">
              <TextAction id={b.id} action="changes" label="Ask for changes" placeholder="What should be different? The coder continues on the same branch." />
              <div className="mt-4 border-t border-line pt-4"><ActionButton id={b.id} action="discard" label="Discard build" kind="danger" confirm="Deletes the branch and its folder. The work is lost." /></div>
            </Card>
          )}
        </div>
      </div>
    </Page>
  );
}
