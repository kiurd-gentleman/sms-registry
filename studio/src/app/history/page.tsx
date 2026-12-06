import Link from "next/link";
import { Card, Empty, Page, StatusPill } from "@/components/ui";
import { usd } from "@/lib/meta";
import { listBuilds } from "@/lib/store";

export const metadata = { title: "History" };

export default function History() {
  const builds = listBuilds();
  const merged = builds.filter((b) => b.status === "merged");
  const total = builds.reduce((n, b) => n + b.costUsd, 0);
  return (
    <Page title="History" sub={`${builds.length} builds · ${merged.length} merged · ${usd(total)} spent in total`}>
      <Card>
        {builds.length ? (
          <div className="-m-4 overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead className="border-b border-line text-xs text-muted"><tr><th className="px-4 py-2 font-medium">Build</th><th className="px-4 py-2 font-medium">Status</th><th className="px-4 py-2 font-medium">Commit</th><th className="px-4 py-2 font-medium">Spend</th><th className="px-4 py-2 font-medium">Started</th></tr></thead>
              <tbody className="divide-y divide-line">
                {builds.map((b) => (
                  <tr key={b.id} className="hover:bg-raised">
                    <td className="px-4 py-2.5"><Link href={`/builds/${b.id}`} className="font-semibold hover:text-accent">{b.title}</Link><div className="font-mono text-xs text-muted">{b.branch}</div></td>
                    <td className="px-4 py-2.5"><StatusPill b={b} /></td>
                    <td className="px-4 py-2.5 font-mono text-xs">{b.mergedSha ?? "—"}</td>
                    <td className="px-4 py-2.5">{usd(b.costUsd)}</td>
                    <td className="px-4 py-2.5 text-muted">{new Date(b.createdAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <Empty>No builds yet.</Empty>}
      </Card>
    </Page>
  );
}
