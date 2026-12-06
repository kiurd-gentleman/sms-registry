import { Breadcrumbs } from "@/components/breadcrumbs";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { StatusBadge } from "@/components/badges";
import { formatMoney } from "@/lib/format";
import { balancesByStudent } from "@/server/fees";
import { Pagination } from "@/components/pagination";
import { pageParam } from "@/lib/pagination";
import { listStudentsPage, referenceData } from "@/server/students";
import { EnrolStudent } from "./enrol-student";

const inputCls = "h-8 rounded-lg border border-input bg-background px-2.5 text-sm";

export default async function StudentsPage(props: PageProps<"/staff/students">) {
  const sp = await props.searchParams;
  const get = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const filters = { q: get("q"), programmeId: get("programmeId"), status: get("status"), academicYearId: get("academicYearId") };
  const [{ rows: students, info }, ref, balances] = await Promise.all([listStudentsPage(filters, pageParam(sp.page)), referenceData(), balancesByStudent()]);
  const filtered = Object.values(filters).some(Boolean);

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Breadcrumbs items={[{ label: "Home", href: "/staff" }, { label: "Students" }]} />
          <h1 className="text-3xl font-bold tracking-tight text-primary">Students</h1>
          <p className="text-sm text-muted-foreground">{info.total} {filtered ? "matching" : "in total"}</p>
        </div>
        <EnrolStudent
          programmes={ref.programmes.map((p) => ({ id: p.id, label: `${p.code}: ${p.name}` }))}
          years={ref.years.map((y) => ({ id: String(y.id), label: y.label + (y.isCurrent ? " (current)" : "") }))}
          defaultYearId={String(ref.years.find((y) => y.isCurrent)?.id ?? ref.years[0]?.id ?? "")}
        />
      </div>

      {/* Plain GET form: filters live in the URL, so a filtered list can be bookmarked or shared. */}
      <form className="flex flex-wrap gap-2" role="search">
        <input name="q" defaultValue={filters.q} placeholder="Search name, Student ID or email" aria-label="Search" className={`${inputCls} min-w-64 flex-1`} />
        <select name="programmeId" defaultValue={filters.programmeId ?? ""} aria-label="Programme" className={inputCls}>
          <option value="">All programmes</option>
          {ref.programmes.map((p) => <option key={p.id} value={p.id}>{p.code}: {p.name}</option>)}
        </select>
        <select name="status" defaultValue={filters.status ?? ""} aria-label="Status" className={inputCls}>
          <option value="">All statuses</option>
          {["ENROLLED", "DEFERRED", "WITHDRAWN", "COMPLETED"].map((s) => <option key={s} value={s}>{s[0] + s.slice(1).toLowerCase()}</option>)}
        </select>
        <select name="academicYearId" defaultValue={filters.academicYearId ?? ""} aria-label="Academic year" className={inputCls}>
          <option value="">All years</option>
          {ref.years.map((y) => <option key={y.id} value={y.id}>{y.label}</option>)}
        </select>
        <button className={buttonVariants({ variant: "secondary" })}>Filter</button>
        {filtered && <Link href="/staff/students" className={buttonVariants({ variant: "ghost" })}>Clear</Link>}
      </form>

      <Card>
        <CardContent>
          {students.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">No students match these filters.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="hidden lg:table-cell">Student ID</TableHead><TableHead>Name</TableHead><TableHead className="hidden sm:table-cell">Programme</TableHead>
                  <TableHead className="hidden md:table-cell">Year</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Balance</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {students.map((s) => {
                  const bal = balances.get(s.id);
                  return (
                    <TableRow key={s.id}>
                      <TableCell className="hidden lg:table-cell font-medium tabular-nums text-xs">{s.studentNumber}</TableCell>
                      <TableCell><Link href={`/staff/students/${s.id}`} className="font-medium hover:underline">{s.fullName}</Link><div className="text-xs text-muted-foreground"><span className="tabular-nums lg:hidden">{s.studentNumber} · </span><span className="sm:hidden">{s.programme.code} · </span><span className="break-all">{s.email}</span></div></TableCell>
                      <TableCell className="hidden sm:table-cell">{s.programme.code}</TableCell>
                      <TableCell className="hidden md:table-cell">{s.academicYear.label} · Y{s.yearOfStudy}</TableCell>
                      <TableCell><StatusBadge status={s.status} /></TableCell>
                      <TableCell className="text-right tabular-nums">
                        {bal === undefined ? "–" : bal.isNegative() ? <span className="text-emerald-700 dark:text-emerald-400">{formatMoney(bal.abs())} credit</span> : formatMoney(bal)}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
          <Pagination info={info} path="/staff/students" params={sp} noun="students" />
        </CardContent>
      </Card>
    </div>
  );
}
