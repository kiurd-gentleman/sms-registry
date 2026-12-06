import { Breadcrumbs } from "@/components/breadcrumbs";
import { Pagination } from "@/components/pagination";
import { paginate, pageParam } from "@/lib/pagination";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ClassBadge } from "@/components/badges";
import { GradeScale } from "@/components/grade-scale";
import { requireStudent } from "@/lib/session";
import { formatDate } from "@/lib/format";
import { studentMarksheet } from "@/server/results";

/** Reads only from the v_student_marksheet view: unpublished drafts do not exist from here. */
export default async function MyResultsPage(props: PageProps<"/student/results">) {
  const me = await requireStudent();
  const sp = await props.searchParams;
  const { items: rows, info } = paginate(await studentMarksheet(me.id), pageParam(sp.page));
  return (
    <div className="grid gap-4">
    <Breadcrumbs items={[{ label: "Home", href: "/student" }, { label: "Results" }]} />
    <Card className="max-w-4xl">
      <CardHeader>
        <CardTitle>My marksheet</CardTitle>
        <CardDescription>Results appear here once the Registry publishes them.</CardDescription>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">No results have been published yet.</p>
        ) : (
          <Table>
            <TableHeader><TableRow><TableHead className="hidden md:table-cell">Module</TableHead><TableHead>Assessment</TableHead><TableHead className="text-right">Mark</TableHead><TableHead>Classification</TableHead><TableHead className="hidden sm:table-cell">Released</TableHead></TableRow></TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.assessment_id}>
                  <TableCell className="hidden md:table-cell">{r.module_code}<div className="text-xs text-muted-foreground">{r.module_title}</div></TableCell>
                  <TableCell>{r.title}<div className="text-xs text-muted-foreground md:hidden">{r.module_code}: {r.module_title}</div></TableCell>
                  {r.result_status === "WITHHELD" ? (
                    <TableCell colSpan={2} className="text-sm text-amber-700 dark:text-amber-400">Result withheld. Please contact the Registry.</TableCell>
                  ) : (
                    <>
                      <TableCell className="text-right tabular-nums"><div className="flex items-center justify-end gap-3">{r.mark != null && <span className="hidden md:block"><GradeScale mark={r.mark} size="sm" /></span>}<span className="w-7 font-semibold">{r.mark ?? "–"}</span></div></TableCell>
                      <TableCell>{r.classification && <ClassBadge value={r.classification} />}</TableCell>
                    </>
                  )}
                  <TableCell className="hidden sm:table-cell text-sm whitespace-nowrap text-muted-foreground">{r.result_status === "PUBLISHED" && r.released_at ? formatDate(r.released_at) : ""}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        <Pagination info={info} path="/student/results" params={sp} noun="results" />
      </CardContent>
    </Card>
    </div>
  );
}
