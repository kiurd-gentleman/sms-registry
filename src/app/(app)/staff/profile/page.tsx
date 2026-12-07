import { KeyRound, UserRound } from "lucide-react";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { pageStaff } from "@/lib/session";
import { formatDate, formatDateTime } from "@/lib/format";
import { getStaffProfile } from "@/server/profile";
import { PasswordForm } from "@/components/password-form";
import { DetailsForm } from "./profile-forms";

export const metadata = { title: "My profile" };

/** Staff "My profile" (D-119): who you are in the Registry, edit name/email, change password. Opened from the sidebar user row. */
export default async function ProfilePage() {
  const me = await pageStaff();
  const p = await getStaffProfile(me.id);
  const initials = p.name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");

  return (
    <div className="grid gap-6">
      <Breadcrumbs items={[{ label: "Home", href: "/staff" }, { label: "My profile" }]} />

      <header className="overflow-hidden rounded-2xl border bg-card">
        <div className="flex flex-wrap items-center gap-5 bg-navy px-6 py-6 text-white">
          <span className="flex size-16 shrink-0 items-center justify-center rounded-full bg-saffron text-xl font-extrabold text-[#2a1a00]" aria-hidden>{initials}</span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold tracking-[0.08em] text-mist uppercase">My profile</p>
            <h1 className="mt-0.5 truncate text-3xl font-bold tracking-tight">{p.name}</h1>
            <p className="mt-1 truncate text-sm text-mist">{p.email} · Registry staff · since {formatDate(p.createdAt)}</p>
          </div>
        </div>
        <dl className="grid grid-cols-3 divide-x text-center">
          {[["Payments recorded", p.stats.payments], ["Marks entered", p.stats.grades], ["Questions to the AI", p.stats.aiRuns]].map(([l, v]) => (
            <div key={l as string} className="px-3 py-4">
              <dd className="text-2xl font-bold tabular-nums">{v}</dd>
              <dt className="text-xs text-muted-foreground sm:text-sm">{l}</dt>
            </div>
          ))}
        </dl>
      </header>

      <div className="grid items-start gap-6 xl:grid-cols-2">
        <section aria-labelledby="det-h" className="rounded-2xl border bg-card p-5 sm:p-6">
          <div className="mb-5 flex items-start gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-registry-tint text-primary" aria-hidden><UserRound className="size-5" /></span>
            <div>
              <h2 id="det-h" className="text-lg font-bold">Your details</h2>
              <p className="text-sm text-muted-foreground">Changes are saved to the audit trail.</p>
            </div>
          </div>
          <DetailsForm initial={{ name: p.name, email: p.email }} locked={p.locked} />
        </section>

        <section aria-labelledby="pw-h" className="rounded-2xl border bg-card p-5 sm:p-6">
          <div className="mb-5 flex items-start gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-registry-tint text-primary" aria-hidden><KeyRound className="size-5" /></span>
            <div>
              <h2 id="pw-h" className="text-lg font-bold">Password</h2>
              <p className="text-sm text-muted-foreground">{p.passwordChangedAt ? `Last changed ${formatDateTime(p.passwordChangedAt)}.` : "Not changed since the account was set up."}</p>
            </div>
          </div>
          <PasswordForm locked={p.locked} />
        </section>
      </div>
    </div>
  );
}
