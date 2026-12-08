import { Gauge, PlugZap, ShieldCheck } from "lucide-react";
import { pageStaff } from "@/lib/session";
import { aiConfig } from "@/lib/ai/config";
import { aiStatus, connectionView } from "@/server/ai/connection";
import { Page, PageHead, TopBar, card } from "@/components/agentic/bits";
import { ConnectionSettings } from "@/components/agentic/connection-settings";

export const metadata = { title: "Settings" };

/** Section heading with the small icon chip used on record, report and profile pages (DESIGN.md). */
function SectionHead({ id, icon: Icon, title, sub }: { id: string; icon: typeof Gauge; title: string; sub?: string }) {
  return (
    <div className="flex items-start gap-3">
      <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-ag-accent-soft text-ag-accent">
        <Icon className="size-[18px]" />
      </span>
      <div className="min-w-0">
        <h2 id={id} className="text-[18px] leading-tight font-semibold">{title}</h2>
        {sub && <p className="mt-0.5 text-[14px] text-ag-muted">{sub}</p>}
      </div>
    </div>
  );
}

const PRIVACY: { lead: string; text: string }[] = [
  { lead: "Same access as staff.", text: "Agents see only what a staff account can see, and never passwords." },
  { lead: "Records leave for the AI service.", text: "To answer, the agents send the records they look up to the service chosen above (Anthropic for Claude, OpenAI for Codex). Ask about what you need, not more." },
  { lead: "Your questions are kept.", text: "Questions and answers stay in My tasks so you can open them again." },
  { lead: "Look-only.", text: "The agents can't change, create or delete anything in the registry, or touch files. Earlier decisions stay in the Activity log." },
];

/** AI assistant → Settings (D-146): what you change first, then what you should know. */
export default async function SettingsPage() {
  await pageStaff();
  const [status, conn] = await Promise.all([aiStatus(), connectionView()]);
  return (
    <>
      <TopBar trail={[{ label: "AI assistant", href: "/staff/ai" }, { label: "Settings" }]} />
      <Page>
        <PageHead title="Settings" sub="Choose which AI answers questions. Changes save straight away." />

        <section aria-labelledby="co-h" className={`${card} p-5 sm:p-6`}>
          <SectionHead id="co-h" icon={PlugZap} title="Connection" sub="The AI service the assistant uses to answer questions." />
          <ConnectionSettings initial={conn} status={status.enabled ? { enabled: true } : { enabled: false, why: status.why }} />
          <p className="mt-4 text-[13px] text-ag-muted">Without a connection, only asking new questions stops; the rest of the Registry works as normal. Every change here is kept in the audit log.</p>
        </section>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <section aria-labelledby="pr-h" className={`${card} p-5 sm:p-6`}>
            <SectionHead id="pr-h" icon={ShieldCheck} title="Privacy and history" />
            <ul className="mt-4 flex flex-col gap-3 text-[14px]">
              {PRIVACY.map((p) => (
                <li key={p.lead} className="text-ag-muted">
                  <span className="font-semibold text-ag-text">{p.lead}</span> {p.text}
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="li-h" className={`${card} flex flex-col p-5 sm:p-6`}>
            <SectionHead id="li-h" icon={Gauge} title="Limits" />
            <dl className="mt-3 divide-y divide-ag-line text-[14px]">
              <div className="flex items-baseline justify-between gap-4 py-2.5">
                <dt className="text-ag-muted">Questions per person, per hour</dt>
                <dd className="font-semibold tabular-nums">{aiConfig.runsPerHour}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-4 py-2.5">
                <dt className="text-ag-muted">Specialist agents called per question, at most</dt>
                <dd className="font-semibold tabular-nums">{aiConfig.maxHandoffs}</dd>
              </div>
              {/* A sentence, not a number: stacked under its label instead of squeezed to the right. */}
              <div className="py-2.5">
                <dt className="text-ag-muted">What the agents can do</dt>
                <dd className="mt-0.5 font-semibold">Look things up only. No changes, no files</dd>
              </div>
            </dl>
            <p className="mt-auto pt-3 text-[13px] text-ag-muted">Set by the server administrator.</p>
          </section>
        </div>
      </Page>
    </>
  );
}
