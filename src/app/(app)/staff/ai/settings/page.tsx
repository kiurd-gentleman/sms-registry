import { requireStaff } from "@/lib/session";
import { aiConfig, aiStatus } from "@/lib/ai/config";
import { Page, PageHead, TopBar, card } from "@/components/agentic/bits";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  await requireStaff();
  const status = aiStatus();
  return (
    <>
      <TopBar trail={[{ label: "AI assistant", href: "/staff/ai" }, { label: "Settings" }]} />
      <Page>
        <PageHead title="Settings" sub="Changes save straight away." />

        <section aria-labelledby="pr-h" className={`${card} p-[22px]`}>
          <h2 id="pr-h" className="text-[18px] font-semibold">Privacy and history</h2>
          <ul className="mt-2.5 flex list-disc flex-col gap-1 pl-5 text-[14px] text-ag-muted">
            <li>Agents see only what a staff account can see. They never see passwords.</li>
            <li>Your questions and the answers are kept in My tasks so you can open them again.</li>
            <li>Decisions stay in the Activity log for good.</li>
            <li>To answer, the agents send the records they look up to the AI service (Anthropic). Ask about what you need, not more.</li>
          </ul>
        </section>

        <section aria-labelledby="li-h" className={`${card} p-[22px]`}>
          <h2 id="li-h" className="text-[18px] font-semibold">Limits</h2>
          <dl className="mt-3 grid gap-x-3 gap-y-2 text-[14px] sm:grid-cols-[240px_1fr]">
            <dt className="text-ag-muted">Most hand-offs per question</dt><dd>{aiConfig.maxHandoffs}</dd>
            <dt className="text-ag-muted">Questions per person per hour</dt><dd>{aiConfig.runsPerHour}</dd>
            <dt className="text-ag-muted">Who can approve changes</dt><dd>Any signed-in staff member, with a reason</dd>
          </dl>
          <p className="mt-3 text-[13px] text-ag-muted">Set by the server administrator.</p>
        </section>

        <section aria-labelledby="co-h" className={`${card} p-[22px]`}>
          <h2 id="co-h" className="text-[18px] font-semibold">Connection</h2>
          <dl className="mt-3 grid gap-x-3 gap-y-2 text-[14px] sm:grid-cols-[160px_1fr]">
            <dt className="text-ag-muted">Status</dt>
            <dd className={`font-medium ${status.enabled ? "text-ag-ok" : "text-ag-warn"}`}>{status.enabled ? "● Connected" : `● Not connected. ${status.why}`}</dd>
            <dt className="text-ag-muted">AI service</dt><dd>Anthropic · {aiConfig.model}</dd>
            <dt className="text-ag-muted">Set up by</dt><dd>Your server administrator (the key is never shown here)</dd>
          </dl>
          <p className="mt-3 text-[13px] text-ag-muted">If the connection is off, everything here still works except asking new questions. The rest of the Registry is never affected.</p>
        </section>
      </Page>
    </>
  );
}
