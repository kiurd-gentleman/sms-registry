import { FilterForm } from "@/components/pending-nav";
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
import { StudentRowActions } from "./student-row-actions";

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

      {/* FilterForm GET (D-152, D-153): filters in the URL (bookmarkable), navigates in-app without a full reload. */}
      <FilterForm action="/staff/students" className="flex flex-wrap gap-2" role="search">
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
      </FilterForm>

      <Card>
        <CardContent>
          {students.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">No students match these filters.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="hidden xl:table-cell">Student ID</TableHead><TableHead>Name</TableHead><TableHead className="hidden sm:table-cell">Programme</TableHead>
                  <TableHead className="hidden md:table-cell">Year</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Balance</TableHead>
                  <TableHead className="whitespace-nowrap border-l text-center">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {students.map((s) => {
                  const bal = balances.get(s.id);
                  return (
                    <TableRow key={s.id}>
                      <TableCell className="hidden xl:table-cell whitespace-nowrap font-medium tabular-nums text-xs">{s.studentNumber}</TableCell>
                      <TableCell><Link href={`/staff/students/${s.id}`} className="block max-w-48 truncate 2xl:max-w-80 font-medium hover:underline" title={s.fullName}>{s.fullName}</Link><div className="max-w-48 truncate 2xl:max-w-80 text-xs text-muted-foreground" title={s.email}><span className="tabular-nums xl:hidden">{s.studentNumber} · </span><span className="sm:hidden">{s.programme.code} · </span><span>{s.email}</span></div></TableCell>
                      <TableCell className="hidden sm:table-cell">{s.programme.code}</TableCell>
                      <TableCell className="hidden md:table-cell whitespace-nowrap">{s.academicYear.label} · Y{s.yearOfStudy}</TableCell>
                      <TableCell><StatusBadge status={s.status} /></TableCell>
                      <TableCell className="whitespace-nowrap text-right tabular-nums">
                        {bal === undefined ? "–" : bal.isNegative() ? <span className="text-emerald-700 dark:text-emerald-400">{formatMoney(bal.abs())} credit</span> : formatMoney(bal)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap border-l">
                        <StudentRowActions
                          student={{ id: s.id, fullName: s.fullName, email: s.email, dateOfBirth: s.dateOfBirth.toISOString().slice(0, 10), yearOfStudy: s.yearOfStudy }}
                          studentNumber={s.studentNumber}
                          counts={s._count}
                        />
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
