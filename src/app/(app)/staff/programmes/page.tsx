import { Breadcrumbs } from "@/components/breadcrumbs";
import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { appConfig, todayISO } from "@/lib/config";
import { cn } from "@/lib/utils";
import { feesOverview } from "@/server/fees";
import { SearchBar } from "@/components/search-bar";
import { listProgrammes } from "@/server/programmes";
import { DeleteProgramme, ProgrammeDialog } from "./programme-actions";
import { ModuleList } from "./module-list";
import { PriceRow } from "./price-row";

/**
 * Programmes module (D-062): each programme with its modules, enrolled students and its price for the chosen year.
 * Prices moved here from the Fees page; Fees is now about who owes what.
 */
export default async function ProgrammesPage(props: PageProps<"/staff/programmes">) {
  const { year: yearParam, q: qParam } = await props.searchParams;
  const q = typeof qParam === "string" && qParam.trim() ? qParam : undefined;
  const [programmes, { years }] = await Promise.all([listProgrammes(q), feesOverview()]);
  const today = todayISO();
  const current = years.find((y) => y.year.startDate <= today) ?? years[0];
  const selected = years.find((y) => String(y.year.id) === yearParam) ?? current;
  const priceBy = new Map(selected?.programmes.map((r) => [r.programme.id, r]));
  const money = { locale: appConfig.locale, currency: appConfig.currency };

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-3xl">
          <Breadcrumbs items={[{ label: "Home", href: "/staff" }, { label: "Programmes" }]} />
          <h1 className="text-3xl font-bold tracking-tight text-primary">Programmes</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            What the Registry offers and what each programme costs. A new student is charged their programme&apos;s price for their year automatically when you enrol them. If you change a price later, press <span className="font-medium text-foreground">Apply</span> on that programme to update students already enrolled.
          </p>
        </div>
        <ProgrammeDialog />
      </div>

      {years.length > 0 && (
        <nav aria-label="Academic year for prices" className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-muted-foreground">Prices for:</span>
          {years.map((y) => (
            <Link
              key={y.year.id}
              href={`/staff/programmes?year=${y.year.id}${q ? `&q=${encodeURIComponent(q)}` : ""}`}
              aria-current={y === selected ? "page" : undefined}
              className={cn("rounded-full border px-3 py-1 text-sm font-medium transition-colors", y === selected ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-muted")}
            >
              {y.year.label}{y === current ? " (current)" : ""}
            </Link>
          ))}
        </nav>
      )}

      <SearchBar path="/staff/programmes" q={q} placeholder="Search programme or module code / name" keep={{ year: typeof yearParam === "string" ? yearParam : undefined }} />
      {programmes.length === 0 && <p className="rounded-xl border bg-card p-6 text-center text-sm text-muted-foreground">{q ? `No programmes match “${q}”.` : "No programmes yet. Use New programme to add one."}</p>}

      {programmes.map((p) => {
        const row = priceBy.get(p.id);
        return (
          <Card key={p.id} id={p.code}>
            <CardHeader>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <CardTitle className="text-lg">{p.name} <span className="text-sm font-normal text-muted-foreground">({p.code})</span></CardTitle>
                <div className="flex gap-1">
                  <ProgrammeDialog programme={{ id: p.id, code: p.code, name: p.name, durationYears: p.durationYears }} />
                  <DeleteProgramme programme={{ id: p.id, code: p.code, name: p.name, durationYears: p.durationYears }} students={p.hasAnyStudents} modules={p.modules.length} />
                </div>
              </div>
              <CardDescription className="flex flex-wrap gap-x-4 gap-y-1">
                <span>{p.durationYears} {p.durationYears === 1 ? "year" : "years"}</span>
                <Link href={`/staff/students?programmeId=${p.id}&status=ENROLLED`} className="text-primary hover:underline">{p.enrolled} enrolled {p.enrolled === 1 ? "student" : "students"} →</Link>
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4">
              {selected && row
                ? <PriceRow key={`${selected.year.id}:${p.id}`} year={selected.year} row={row} money={money} showName={false} />
                : <p className="text-sm text-muted-foreground">Add an academic year to set prices.</p>}
              <ModuleList programme={{ id: p.id, code: p.code }} modules={p.modules} />
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
