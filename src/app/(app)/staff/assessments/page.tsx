import { Breadcrumbs } from "@/components/breadcrumbs";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDateTime } from "@/lib/format";
import { Pagination } from "@/components/pagination";
import { pageParam } from "@/lib/pagination";
import { SearchBar } from "@/components/search-bar";
import { listAssessmentsPage, modulesForSelect } from "@/server/assessments";
import { referenceData } from "@/server/students";
import { NewAssessment } from "./new-assessment";

export default async function AssessmentsPage(props: PageProps<"/staff/assessments">) {
  const sp = await props.searchParams;
  const get = (k: string) => (typeof sp[k] === "string" && sp[k] ? (sp[k] as string) : undefined);
  const filters = { q: get("q"), programmeId: get("programmeId") };
  const filtered = Boolean(filters.q || filters.programmeId);
  const [{ rows: assessments, info }, modules, ref] = await Promise.all([listAssessmentsPage(pageParam(sp.page), filters), modulesForSelect(), referenceData()]);
  const now = new Date();
  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-3xl">
        <Breadcrumbs items={[{ label: "Home", href: "/staff" }, { label: "Assessments" }]} />
        <h1 className="text-3xl font-bold tracking-tight text-primary">Assessments</h1>
        <p className="mt-1 text-sm text-muted-foreground"><span className="font-medium text-foreground">Students</span> = everyone enrolled on the programme, plus anyone who already handed in work. Press <span className="font-medium text-foreground">View students</span> to see who they are, who has handed in, and to mark their work.</p>
        </div>
        <NewAssessment modules={modules.map((m) => ({ id: m.id, label: `${m.code}: ${m.title} (${m.programme.code})` }))} />
      </div>
      <SearchBar path="/staff/assessments" q={filters.q} placeholder="Search title, module or programme" active={filtered}>
        <select name="programmeId" defaultValue={filters.programmeId ?? ""} aria-label="Programme" className="h-8 rounded-lg border border-input bg-background px-2.5 text-sm">
          <option value="">All programmes</option>
          {ref.programmes.map((p) => <option key={p.id} value={p.id}>{p.code}: {p.name}</option>)}
        </select>
      </SearchBar>
      <Card>
        <CardContent>
          {assessments.length === 0 ? <p className="py-6 text-center text-sm text-muted-foreground">{filtered ? "No assessments match your search." : "No assessments yet. Use New assessment to create one."}</p> : (
          <Table>
            <TableHeader><TableRow><TableHead>Assessment</TableHead><TableHead className="hidden md:table-cell">Deadline</TableHead><TableHead className="hidden sm:table-cell">State</TableHead><TableHead className="hidden xl:table-cell text-right">Students</TableHead><TableHead className="text-right">Submitted</TableHead><TableHead className="hidden xl:table-cell text-right">Late</TableHead><TableHead className="hidden sm:table-cell text-right">Graded</TableHead><TableHead className="hidden sm:table-cell" /></TableRow></TableHeader>
            <TableBody>
              {assessments.map((a) => {
                const state = now <= a.deadline ? "Open" : a.closesAt && now > a.closesAt ? "Closed" : "Late window";
                return (
                  <TableRow key={a.id}>
                    <TableCell><Link href={`/staff/assessments/${a.id}`} className="font-medium text-primary underline-offset-4 hover:underline">{a.title}</Link><div className="text-xs text-muted-foreground">{a.module.code}: {a.module.title} · {a.module.programme.code}</div><div className="mt-0.5 text-xs text-muted-foreground md:hidden">Due {formatDateTime(a.deadline)} · {state}</div></TableCell>
                    <TableCell className="hidden md:table-cell text-sm">{formatDateTime(a.deadline)}{a.closesAt && <div className="text-xs text-muted-foreground">cut-off {formatDateTime(a.closesAt)}</div>}</TableCell>
                    <TableCell className="hidden sm:table-cell"><Badge variant={state === "Open" ? "default" : state === "Closed" ? "outline" : "secondary"}>{state}</Badge></TableCell>
                    <TableCell className="hidden xl:table-cell text-right font-medium tabular-nums"><Link href={`/staff/assessments/${a.id}`} className="text-primary hover:underline">{a.students}</Link></TableCell>
                    <TableCell className="text-right tabular-nums">{a.submitted} <span className="text-xs text-muted-foreground">of {a.students}</span></TableCell>
                    <TableCell className="hidden xl:table-cell text-right">{a.late > 0 ? <span className="text-destructive">{a.late}</span> : 0}</TableCell>
                    <TableCell className="hidden sm:table-cell text-right">{a.graded}{a.drafts > 0 && <span className="text-xs text-muted-foreground"> ({a.drafts} draft)</span>}</TableCell>
                    <TableCell className="hidden sm:table-cell text-right"><Link href={`/staff/assessments/${a.id}`} className="inline-flex items-center rounded-md border px-2.5 py-1 text-sm font-medium whitespace-nowrap text-primary hover:bg-muted">View students →</Link></TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          )}
          <Pagination info={info} path="/staff/assessments" params={sp} noun="assessments" />
        </CardContent>
      </Card>
    </div>
  );
}
