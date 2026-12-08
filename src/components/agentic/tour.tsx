"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";

const STEPS = [
  { title: "Ask in plain words", body: "Type a question on Home, like you would ask a colleague. No codes or special words needed." },
  { title: "The agents look it up", body: "A coordinator hands parts of your question to the right agents. You can watch each step, or just wait for the answer." },
  { title: "It only looks things up", body: "The agents never change, create or delete anything: no records, payments, marks or files. When something needs changing, you do it yourself on the registry pages." },
  { title: "Where to find things", body: "Everything is under AI assistant in the side menu: Ask, My tasks and Settings. The Activity log and the agents list are linked from the Ask page. Take this tour again any time from the Ask page." },
];
const SEEN = "ag_tour_seen";

/** 1-minute tour (D-086). Opens on the first visit, or with ?tour=1 from the menu. */
export function Tour() {
  const params = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const [step, setStep] = useState(0);
  const [, rerender] = useState(0);
  // First visit = nothing in localStorage. Read on the client only (server snapshot: false), so no hydration mismatch.
  const firstVisit = useSyncExternalStore(() => () => {}, () => !localStorage.getItem(SEEN), () => false);
  const open = params.get("tour") === "1" || firstVisit;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  function close() {
    localStorage.setItem(SEEN, "1");
    setStep(0);
    rerender((n) => n + 1);
    if (params.get("tour")) router.replace(path);
  }
  if (!open) return null;
  const last = step === STEPS.length - 1;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-6">
      <section role="dialog" aria-modal="true" aria-labelledby="tour-h" className="w-full max-w-[560px] overflow-hidden rounded-[18px] border border-ag-line bg-ag-surface shadow-[0_24px_60px_rgba(0,0,0,.28)]">
        <div className="px-7 pb-6 pt-7">
          <div className="text-[13px] text-ag-muted">Step {step + 1} of {STEPS.length}</div>
          <h2 id="tour-h" className="mt-1 text-[22px] font-semibold tracking-[-0.015em]">{STEPS[step].title}</h2>
          <p className="mt-1.5 min-h-12 text-[15px] text-ag-muted">{STEPS[step].body}</p>
          <div className="mt-6 flex items-center gap-2.5">
            <div aria-hidden className="flex gap-1.5">
              {STEPS.map((_, i) => <span key={i} className={`h-2 rounded ${i === step ? "w-[22px]" : "w-2"} ${i <= step ? "bg-ag-accent" : "bg-ag-line2"}`} />)}
            </div>
            <button type="button" onClick={close} className="ml-auto h-10 px-3 text-[14px] text-ag-muted hover:text-ag-text">Skip tour</button>
            {step > 0 && <button type="button" onClick={() => setStep(step - 1)} className="h-10 rounded-lg border border-ag-line2 px-3.5 text-[14px] text-ag-text">Back</button>}
            <button type="button" autoFocus onClick={() => (last ? close() : setStep(step + 1))} className="h-10 rounded-lg bg-ag-accent px-[18px] text-[14px] font-semibold text-ag-on-accent">{last ? "Start asking" : "Next"}</button>
          </div>
        </div>
      </section>
    </div>
  );
}
