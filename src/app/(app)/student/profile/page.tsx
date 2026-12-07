import { KeyRound, Mail, UserRound } from "lucide-react";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { PortalHero } from "@/components/panel-shell";
import { PasswordForm } from "@/components/password-form";
import { pageStudent } from "@/lib/session";
import { formatDate, formatDateTime } from "@/lib/format";
import { getStudentProfile } from "@/server/profile";

export const metadata = { title: "My profile" };

const STATUS: Record<string, string> = { ENROLLED: "Enrolled", DEFERRED: "Deferred", WITHDRAWN: "Withdrawn", COMPLETED: "Completed" };

/**
 * Student "My profile" (D-122): the details the Registry holds (read-only: staff own them, so corrections go
 * through the Registry) and a change-password card. Opened from the avatar in the portal bar.
 */
export default async function StudentProfilePage() {
  const me = await pageStudent();
  const { student: s, locked, passwordChangedAt } = await getStudentProfile(me.id);
  const initials = s.fullName.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");
  const rows: [string, string, string?][] = [
    ["Full name", s.fullName],
    ["Student number", s.studentNumber],
    ["Email", s.email, "You sign in with this email."],
    ["Date of birth", formatDate(s.dateOfBirth)],
    ["Programme", `${s.programme.code}: ${s.programme.name}`, `${s.programme.durationYears} ${s.programme.durationYears === 1 ? "year" : "years"}`],
    ["Academic year", s.academicYear.label, `Year ${s.yearOfStudy} of ${s.programme.durationYears}`],
    ["Enrolment status", STATUS[s.status] ?? s.status, `since ${formatDate(s.statusChangedAt)}${s.statusReason ? ` · ${s.statusReason}` : ""}`],
  ];

  return (
    <div className="grid gap-6">
      <PortalHero>
        <div className="[&_a]:text-portal-soft [&_a:hover]:text-white [&_ol]:text-portal-soft [&_span]:text-portal-soft"><Breadcrumbs items={[{ label: "Home", href: "/student" }, { label: "My profile" }]} /></div>
        <div className="mt-4 flex flex-wrap items-center gap-5">
          <span className="flex size-16 shrink-0 items-center justify-center rounded-full bg-saffron text-xl font-extrabold text-[#2a1a00]" aria-hidden>{initials}</span>
          <div className="min-w-0">
            <h1 className="truncate text-4xl font-extrabold tracking-tight">{s.fullName}</h1>
            <p className="mt-1 text-portal-soft tabular-nums">{s.studentNumber} · {s.programme.name}</p>
          </div>
        </div>
      </PortalHero>

      <div className="relative -mt-20 grid items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section aria-labelledby="det-h" className="rounded-2xl border bg-card p-5 shadow-[0_12px_32px_-16px_rgba(30,27,75,.35)] sm:p-6">
          <div className="mb-5 flex items-start gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary" aria-hidden><UserRound className="size-5" /></span>
            <div>
              <h2 id="det-h" className="text-lg font-extrabold">My details</h2>
              <p className="text-sm text-muted-foreground">What the Registry holds about you.</p>
            </div>
          </div>
          <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
            {rows.map(([label, value, sub]) => (
              <div key={label} className="min-w-0">
                <dt className="text-xs font-bold tracking-wide text-muted-foreground uppercase">{label}</dt>
                <dd className="mt-1 font-semibold break-words">{value}</dd>
                {sub && <dd className="text-xs text-muted-foreground">{sub}</dd>}
              </div>
            ))}
          </dl>
          <p className="mt-6 flex items-start gap-3 rounded-xl bg-muted/60 px-4 py-3 text-sm text-muted-foreground">
            <Mail className="mt-0.5 size-4 shrink-0" aria-hidden />
            Something wrong or out of date? Contact the Registry and they will correct it. Your details are kept by the Registry so your records, fees and results stay consistent.
          </p>
        </section>

        <section aria-labelledby="pw-h" className="rounded-2xl border bg-card p-5 shadow-[0_12px_32px_-16px_rgba(30,27,75,.35)] sm:p-6">
          <div className="mb-5 flex items-start gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary" aria-hidden><KeyRound className="size-5" /></span>
            <div>
              <h2 id="pw-h" className="text-lg font-extrabold">Password</h2>
              <p className="text-sm text-muted-foreground">{passwordChangedAt ? `Last changed ${formatDateTime(passwordChangedAt)}.` : "If the Registry gave you a temporary password, change it here."}</p>
            </div>
          </div>
          <PasswordForm locked={locked} />
        </section>
      </div>
    </div>
  );
}
