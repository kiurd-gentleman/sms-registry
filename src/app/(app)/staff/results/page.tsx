import { Breadcrumbs } from "@/components/breadcrumbs";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { StatusBadge } from "@/components/badges";
import { Pagination } from "@/components/pagination";
import { paginate, pageParam } from "@/lib/pagination";
import { resultsOverview } from "@/server/results";
import { ReleaseControls } from "../students/[id]/actions";

export default async function ResultsPage(props: PageProps<"/staff/results">) {
  const sp = await props.searchParams;
  const all = await resultsOverview();
  const { items: rows, info } = paginate(all, pageParam(sp.page));
  return (
    <div className="grid gap-6">
      <div>
        <Breadcrumbs items={[{ label: "Home", href: "/staff" }, { label: "Results" }]} />
        <h1 className="text-3xl font-bold tracking-tight text-primary">Results release</h1>
        <p className="text-sm text-muted-foreground">Publish or withhold results per student. Students only ever see published marks; withheld results show a notice to contact the Registry.</p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Students with grades</CardTitle>
          <CardDescription>Students with overdue fees are flagged before publishing. Staff decide; nothing is withheld automatically.</CardDescription>
        </CardHeader>
        <CardContent>
          {rows.length === 0 ? <p className="text-sm text-muted-foreground">No grades entered yet.</p> : (
            <Table>
              <TableHeader><TableRow><TableHead>Student</TableHead><TableHead className="hidden md:table-cell text-right">Draft</TableHead><TableHead className="hidden md:table-cell text-right">Published</TableHead><TableHead className="hidden md:table-cell text-right">Withheld</TableHead><TableHead className="sm:w-[22rem]">Action</TableHead></TableRow></TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.id} className="align-top">
                    <TableCell>
                      <Link href={`/staff/students/${r.id}`} className="font-medium hover:underline">{r.fullName}</Link>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                        {r.studentNumber} · {r.programme}
                        {r.status !== "ENROLLED" && <StatusBadge status={r.status} />}
                        {r.overdueFees && <Badge variant="destructive">Overdue fees</Badge>}
                      </div>
                      <div className="mt-1 text-xs text-muted-foreground md:hidden">{r.draft} draft · {r.published} published · {r.withheld} withheld</div>
                    </TableCell>
                    <TableCell className="hidden md:table-cell text-right">{r.draft}</TableCell>
                    <TableCell className="hidden md:table-cell text-right">{r.published}</TableCell>
                    <TableCell className="hidden md:table-cell text-right">{r.withheld}{r.withheldReason && <div className="text-xs text-muted-foreground">{r.withheldReason.replace("_", " ").toLowerCase()}</div>}</TableCell>
                    <TableCell><ReleaseControls studentId={r.id} draft={r.draft} published={r.published} withheld={r.withheld} overdueFees={r.overdueFees} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          <Pagination info={info} path="/staff/results" params={sp} noun="students" />
        </CardContent>
      </Card>
    </div>
  );
}
