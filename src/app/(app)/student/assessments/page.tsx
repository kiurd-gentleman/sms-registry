import Link from "next/link";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { Pagination } from "@/components/pagination";
import { StudentAssessmentCard, assessmentState, type AssessmentState } from "@/components/student-assessment-card";
import { pageStudent } from "@/lib/session";
import { paginate, pageParam } from "@/lib/pagination";
import { cn } from "@/lib/utils";
import { listAssessmentsForStudent } from "@/server/assessments";

export const metadata = { title: "Assessments" };

const TABS: { id: string; label: string; match: (s: AssessmentState) => boolean }[] = [
  { id: "all", label: "All", match: () => true },
  { id: "todo", label: "To hand in", match: (s) => s === "todo" || s === "late" },
  { id: "done", label: "Handed in", match: (s) => s === "done" },
  { id: "closed", label: "Closed", match: (s) => s === "closed" },
];

/** Student Assessments page (D-108): every assessment on the student's programme, filter by state, open one to submit or view. */
export default async function MyAssessmentsPage(props: PageProps<"/student/assessments">) {
  const me = await pageStudent();
  const sp = await props.searchParams;
  const { student, assessments } = await listAssessmentsForStudent(me.id);
  const enrolled = student.status === "ENROLLED";
  const withState = assessments.map((a) => ({ a, s: assessmentState(a, enrolled).state }));
  const tab = TABS.find((t) => t.id === sp.tab) ?? TABS[0];
  const { items, info } = paginate(withState.filter((x) => tab.match(x.s)), pageParam(sp.page));

  return (
    <div className="grid gap-5">
      <Breadcrumbs items={[{ label: "Home", href: "/student" }, { label: "Assessments" }]} />
      <header>
        <h1 className="text-3xl font-extrabold tracking-tight">My assessments</h1>
        <p className="mt-1 max-w-3xl text-muted-foreground">
          Everything set for {student.programme.name}. Replace your upload as often as you like before the deadline. After it, work is accepted until the cut-off but marked late.
        </p>
        {!enrolled && <p className="mt-2 text-sm font-semibold text-destructive">You can&apos;t hand in work while your status is not Enrolled. Please contact the Registry.</p>}
      </header>

      <nav aria-label="Filter assessments" className="flex flex-wrap gap-2">
        {TABS.map((t) => {
          const on = t.id === tab.id;
          const n = withState.filter((x) => t.match(x.s)).length;
          return (
            <Link
              key={t.id}
              href={t.id === "all" ? "/student/assessments" : `/student/assessments?tab=${t.id}`}
              aria-current={on ? "page" : undefined}
              className={cn("inline-flex h-10 items-center gap-1.5 rounded-full border px-4 text-sm font-bold transition-colors", on ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-muted")}
            >
              {t.label}<span className={cn("tabular-nums", on ? "opacity-80" : "text-muted-foreground")}>{n}</span>
            </Link>
          );
        })}
      </nav>

      {items.length === 0 ? (
        <p className="rounded-2xl border bg-card px-5 py-8 text-center text-muted-foreground">
          {assessments.length === 0 ? "No assessments have been set for your programme yet." : "Nothing here right now."}
        </p>
      ) : (
        <ul className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
          {items.map(({ a }) => <StudentAssessmentCard key={a.id} a={a} enrolled={enrolled} />)}
        </ul>
      )}
      <Pagination info={info} path="/student/assessments" params={sp} noun="assessments" />
    </div>
  );
}
