import Link from "next/link";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { LateBadge, ResultBadge, StatusBadge } from "@/components/badges";
import { formatDateTime, formatDuration } from "@/lib/format";
import { Pagination } from "@/components/pagination";
import { paginate, pageParam } from "@/lib/pagination";
import { gradebook } from "@/server/results";
import { GradeCell } from "./grade-row";

export default async function AssessmentPage(props: PageProps<"/staff/assessments/[id]">) {
  const { id } = await props.params;
  const sp = await props.searchParams;
  const { assessment: a, rows } = await gradebook(id);
  const { items: pageRows, info } = paginate(rows, pageParam(sp.page));
  const now = new Date();
  const submitted = rows.filter((r) => r.submission).length;
  const state = now <= a.deadline ? "Open" : a.closesAt && now > a.closesAt ? "Closed" : "Late window: late work still accepted";

  return (
    <div className="grid gap-6">
      <div>
        <Breadcrumbs items={[{ label: "Home", href: "/staff" }, { label: "Assessments", href: "/staff/assessments" }, { label: a.title }]} />
        <h1 className="text-3xl font-bold tracking-tight text-primary">{a.title}</h1>
        <p className="text-sm text-muted-foreground">{a.module.code}: {a.module.title} · {a.module.programme.code}</p>
        <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
          <Badge variant="secondary">{state}</Badge>
          <span>Deadline {formatDateTime(a.deadline)}</span>
          <span className="text-muted-foreground">{a.closesAt ? `Cut-off ${formatDateTime(a.closesAt)}` : "No hard cut-off"}</span>
        </div>
        {a.description && <p className="mt-2 max-w-3xl text-sm">{a.description}</p>}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Students on this assessment ({rows.length})</CardTitle>
          <CardDescription><span className="font-medium text-foreground">{submitted} of {rows.length} handed in · {rows.length - submitted} not yet.</span> Everyone enrolled on {a.module.programme.code}, plus anyone who already handed in work. Pass ≥ 40 · Merit ≥ 60 · Distinction ≥ 70. Marks stay as drafts until published from the Results page or the student&apos;s profile.</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader><TableRow><TableHead>Student</TableHead><TableHead className="hidden sm:table-cell">Submission</TableHead><TableHead>Mark</TableHead><TableHead className="hidden md:table-cell">Release</TableHead></TableRow></TableHeader>
            <TableBody>
              {pageRows.map((r) => (
                <TableRow key={r.student.id} className="align-top">
                  <TableCell>
                    <Link href={`/staff/students/${r.student.id}`} className="font-medium hover:underline">{r.student.fullName}</Link>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">{r.student.studentNumber} {r.student.status !== "ENROLLED" && <StatusBadge status={r.student.status} />}</div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs sm:hidden">{r.submission ? <a href={`/api/files/${r.submission.latest.id}`} className="text-primary hover:underline">Handed in</a> : <span className="text-muted-foreground">Not submitted</span>}{r.submission?.late && <LateBadge by={formatDuration(r.submission.lateByMs)} />}{r.grade && <span className="md:hidden"><ResultBadge status={r.grade.resultStatus} /></span>}</div>
                  </TableCell>
                  <TableCell className="hidden sm:table-cell text-sm">
                    {r.submission ? (
                      <div className="grid gap-1">
                        <a href={`/api/files/${r.submission.latest.id}`} className="hover:underline">{r.submission.latest.originalFilename}</a>
                        <span className="text-xs text-muted-foreground">{formatDateTime(r.submission.latest.submittedAt)} · version {r.submission.latest.versionNumber}{r.submission.versions > 1 ? ` of ${r.submission.versions}` : ""}</span>
                        {r.submission.late && <LateBadge by={formatDuration(r.submission.lateByMs)} />}
                      </div>
                    ) : <span className="text-muted-foreground">Not submitted</span>}
                  </TableCell>
                  <TableCell>
                    <GradeCell
                      studentId={r.student.id}
                      assessmentId={a.id}
                      grade={r.grade ? { mark: r.grade.mark, outcome: r.grade.outcome, version: r.grade.version, resultStatus: r.grade.resultStatus } : null}
                    />
                  </TableCell>
                  <TableCell className="hidden md:table-cell">{r.grade ? <ResultBadge status={r.grade.resultStatus} /> : <span className="text-xs text-muted-foreground">–</span>}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Pagination info={info} path={`/staff/assessments/${a.id}`} params={sp} noun="students" />
        </CardContent>
      </Card>
    </div>
  );
}
