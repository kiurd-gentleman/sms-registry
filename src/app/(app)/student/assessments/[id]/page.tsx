import { Breadcrumbs } from "@/components/breadcrumbs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { LateBadge } from "@/components/badges";
import { requireStudent } from "@/lib/session";
import { formatDateTime, formatDuration } from "@/lib/format";
import { getAssessmentForStudent } from "@/server/assessments";
import { UploadForm } from "./upload-form";

export default async function SubmitPage(props: PageProps<"/student/assessments/[id]">) {
  const me = await requireStudent();
  const { id } = await props.params;
  const { student, assessment: a, window: w } = await getAssessmentForStudent(me.id, id);
  const versions = a.submission?.versions ?? [];

  return (
    <div className="grid max-w-3xl gap-6">
      <div>
        <Breadcrumbs items={[{ label: "Home", href: "/student" }, { label: "Assessments", href: "/student#assessments" }, { label: a.title }]} />
        <h1 className="text-3xl font-bold tracking-tight text-primary">{a.title}</h1>
        <p className="text-sm text-muted-foreground">{a.module.code}: {a.module.title}</p>
        <p className="mt-2 text-sm">Deadline <b>{formatDateTime(a.deadline)}</b>{a.closesAt ? <> · final cut-off {formatDateTime(a.closesAt)}</> : " · no cut-off"}</p>
        {a.description && <p className="mt-2 text-sm">{a.description}</p>}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{versions.length ? "Replace your submission" : "Submit your work"}</CardTitle>
          <CardDescription>One submission per assessment. Each upload before the deadline is kept as a new version; the latest one is marked.</CardDescription>
        </CardHeader>
        <CardContent>
          {student.status !== "ENROLLED" ? (
            <p className="text-sm text-muted-foreground">Only enrolled students can submit work. Your status is {student.status.toLowerCase()}.</p>
          ) : w.kind === "closed" ? (
            <p className="text-sm text-muted-foreground">This assessment is closed. Contact your module leader if you have approved mitigating circumstances.</p>
          ) : w.kind === "late-blocked" ? (
            <p className="text-sm text-muted-foreground">The deadline has passed. Your on-time submission stands and can&apos;t be replaced with a late one.</p>
          ) : (
            <UploadForm assessmentId={a.id} late={w.kind === "late-allowed"} />
          )}
        </CardContent>
      </Card>

      {versions.length > 0 && (
        <Card>
          <CardHeader><CardTitle>Your uploads</CardTitle></CardHeader>
          <CardContent>
            <ul className="grid gap-2 text-sm">
              {versions.map((v, i) => (
                <li key={v.id} className="flex flex-wrap items-center gap-2">
                  <a href={`/api/files/${v.id}`} className="font-medium hover:underline">v{v.versionNumber}: {v.originalFilename}</a>
                  <span className="text-muted-foreground">{formatDateTime(v.submittedAt)}</span>
                  {i === 0 && <span className="text-xs text-muted-foreground">(the version that will be marked)</span>}
                  {v.submittedAt > a.deadline && <LateBadge by={formatDuration(v.submittedAt.getTime() - a.deadline.getTime())} />}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
