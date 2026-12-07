import { FilterForm, PendingArea } from "@/components/pending-nav";
import Link from "next/link";
import { ArrowRight, FileText, Search } from "lucide-react";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { Pagination } from "@/components/pagination";
import { StatusBadge } from "@/components/badges";
import { pageStaff } from "@/lib/session";
import { pageParam } from "@/lib/pagination";
import { listStudentsPage, referenceData } from "@/server/students";

export const metadata = { title: "Reports" };

/** Reports (D-110): pick a student to open their full report. Same search and filters as the Students list. */
export default async function ReportsPage(props: PageProps<"/staff/reports">) {
  await pageStaff();
  const sp = await props.searchParams;
  const get = (k: string) => (typeof sp[k] === "string" && sp[k] ? (sp[k] as string) : undefined);
  const filters = { q: get("q"), programmeId: get("programmeId"), status: get("status") };
  const [{ rows, info }, { programmes }] = await Promise.all([listStudentsPage(filters, pageParam(sp.page)), referenceData()]);
  const field = "h-11 rounded-lg border bg-card px-3 text-sm";

  return (
    <div className="grid gap-6">
      <div>
        <Breadcrumbs items={[{ label: "Home", href: "/staff" }, { label: "Reports" }]} />
        <h1 className="text-3xl font-bold tracking-tight text-primary">Student report</h1>
        <p className="mt-1 max-w-3xl text-muted-foreground">
          Everything about one student on a single page: details, enrolment, fees and payments, coursework, results and history. Pick a student to open it, then print or save it as a PDF.
        </p>
      </div>

      <section className="rounded-2xl border bg-card p-5 sm:p-6">
        <FilterForm action="/staff/reports" role="search" className="flex flex-wrap items-end gap-3">
          <label className="grid flex-[1_1_320px] gap-1.5 text-sm font-medium">
            Find a student
            <span className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <input name="q" defaultValue={filters.q} placeholder="Name or student number, e.g. SMS-2026-0001" className={`${field} w-full pl-9`} />
            </span>
          </label>
          <label className="grid gap-1.5 text-sm font-medium">
            Programme
            <select name="programmeId" defaultValue={filters.programmeId ?? ""} className={field}>
              <option value="">All programmes</option>
              {programmes.map((p) => <option key={p.id} value={p.id}>{p.code}: {p.name}</option>)}
            </select>
          </label>
          <label className="grid gap-1.5 text-sm font-medium">
            Status
            <select name="status" defaultValue={filters.status ?? ""} className={field}>
              <option value="">Any status</option>
              {["ENROLLED", "DEFERRED", "WITHDRAWN", "COMPLETED"].map((s) => <option key={s} value={s}>{s[0] + s.slice(1).toLowerCase()}</option>)}
            </select>
          </label>
          <button className="h-11 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-registry-deep">Search</button>
          {(filters.q || filters.programmeId || filters.status) && <Link href="/staff/reports" className="h-11 content-center px-2 text-sm text-muted-foreground hover:underline">Clear</Link>}
        </FilterForm>

        <PendingArea>
        {rows.length === 0 ? (
          <p className="mt-6 rounded-xl bg-muted/50 px-4 py-8 text-center text-muted-foreground">No students match. Try part of the name or number.</p>
        ) : (
          <ul className="mt-6 grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
            {rows.map((s) => (
              <li key={s.id}>
                <Link href={`/staff/reports/students/${s.id}`} className="group flex items-center gap-4 rounded-xl border p-4 transition-colors hover:border-primary hover:bg-registry-tint/40">
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-registry-tint text-sm font-bold text-primary" aria-hidden>
                    {s.fullName.split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{s.fullName}</span>
                    <span className="block truncate text-xs text-muted-foreground tabular-nums">{s.studentNumber} · {s.programme.code} · {s.academicYear.label}</span>
                  </span>
                  <StatusBadge status={s.status} />
                  <span className="hidden items-center gap-1 text-sm font-semibold text-primary sm:inline-flex">
                    <FileText className="size-4" aria-hidden />Report<ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        </PendingArea>
        <Pagination info={info} path="/staff/reports" params={sp} noun="students" />
      </section>
    </div>
  );
}
