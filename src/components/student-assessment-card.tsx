import Link from "next/link";
import { LateBadge } from "@/components/badges";
import { formatDateTime, formatDuration } from "@/lib/format";
import { cn } from "@/lib/utils";
import { submissionWindow, type listAssessmentsForStudent } from "@/server/assessments";

export type StudentAssessment = Awaited<ReturnType<typeof listAssessmentsForStudent>>["assessments"][number];
export type AssessmentState = "todo" | "late" | "done" | "closed";

const pill = "rounded-full px-2.5 py-0.5 text-xs font-bold whitespace-nowrap";

/** One state per card, shared by the overview and the Assessments page (D-108). */
export function assessmentState(a: StudentAssessment, enrolled: boolean) {
  const latest = a.submission?.versions[0];
  const w = submissionWindow(a, Boolean(a.submission));
  const canSubmit = enrolled && (w.kind === "open" || w.kind === "late-allowed");
  const state: AssessmentState = latest ? "done" : canSubmit ? (w.kind === "late-allowed" ? "late" : "todo") : "closed";
  const tag = latest ? { label: "Handed in", cls: "bg-[#e6f4ea] text-[#2f6b47]" }
    : canSubmit ? (w.kind === "late-allowed" ? { label: "Late allowed", cls: "bg-destructive/10 text-destructive" } : { label: "Open", cls: "bg-saffron text-[#2a1a00]" })
    : { label: !enrolled ? "Not enrolled" : w.kind === "closed" ? "Closed" : "Deadline passed", cls: "bg-muted text-muted-foreground" };
  return { latest, w, canSubmit, state, tag };
}

export function StudentAssessmentCard({ a, enrolled }: { a: StudentAssessment; enrolled: boolean }) {
  const { latest, w, canSubmit, tag } = assessmentState(a, enrolled);
  return (
    <li className={cn("flex flex-col gap-2 rounded-2xl border bg-card p-4", canSubmit && !latest && "border-saffron/50 bg-[#fffbf3]")}>
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-xs font-bold text-muted-foreground">{a.module.code} · {a.module.title}</span>
        <span className={cn(pill, tag.cls)}>{tag.label}</span>
      </div>
      <p className="font-extrabold">{a.title}</p>
      <p className="text-[13px] text-muted-foreground">
        Due {formatDateTime(a.deadline)}
        {a.closesAt && <> · cut-off {formatDateTime(a.closesAt)}</>}
      </p>
      {latest && (
        <div className="flex flex-wrap items-center gap-2 text-[13px]">
          <span className="truncate">{latest.originalFilename} <span className="text-muted-foreground">(v{latest.versionNumber})</span></span>
          {latest.submittedAt > a.deadline && <LateBadge by={formatDuration(latest.submittedAt.getTime() - a.deadline.getTime())} />}
        </div>
      )}
      <div className="mt-auto pt-1">
        {canSubmit ? (
          <Link href={`/student/assessments/${a.id}`} className="inline-flex h-9 w-fit items-center rounded-full bg-primary px-4 text-sm font-bold text-primary-foreground transition-colors hover:bg-portal-deep">
            {latest ? "Resubmit" : w.kind === "late-allowed" ? "Submit late" : "Submit"}
          </Link>
        ) : (
          <Link href={`/student/assessments/${a.id}`} className="inline-flex h-9 w-fit items-center rounded-full border px-4 text-sm font-bold transition-colors hover:bg-muted">
            View details
          </Link>
        )}
      </div>
    </li>
  );
}
