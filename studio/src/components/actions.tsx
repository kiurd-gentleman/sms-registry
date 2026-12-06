"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { btn, input } from "./styles";

async function post(url: string, body: unknown) {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? `Request failed (${r.status})`);
  return j;
}

/** One button that sends an action to /api/builds/[id]. */
export function ActionButton({ id, action, label, kind = "ghost", confirm: ask, extra }: { id: string; action: string; label: string; kind?: keyof typeof btn; confirm?: string; extra?: Record<string, unknown> }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [err, setErr] = useState("");
  const [sure, setSure] = useState(false);
  const go = () => {
    if (ask && !sure) return setSure(true);
    setErr("");
    start(async () => {
      try { await post(`/api/builds/${id}`, { action, ...extra }); router.refresh(); }
      catch (e) { setErr((e as Error).message); }
      setSure(false);
    });
  };
  return (
    <span className="inline-flex flex-col gap-1">
      <span className="inline-flex gap-2">
        <button type="button" className={btn[kind]} disabled={pending} onClick={go}>{pending ? "Working…" : sure ? `Yes, ${label.toLowerCase()}` : label}</button>
        {sure && <button type="button" className={btn.ghost} onClick={() => setSure(false)}>Cancel</button>}
      </span>
      {sure && ask && <span className="max-w-xs text-xs text-warn">{ask}</span>}
      {err && <span role="alert" className="max-w-xs text-xs text-bad">{err}</span>}
    </span>
  );
}

/** A text box + send button for actions that carry text (message, replan, changes). */
export function TextAction({ id, action, label, placeholder, rows = 3, kind = "ghost" }: { id: string; action: string; label: string; placeholder: string; rows?: number; kind?: keyof typeof btn }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  return (
    <form className="flex flex-col gap-2" onSubmit={(e) => {
      e.preventDefault();
      setErr("");
      start(async () => {
        try { await post(`/api/builds/${id}`, { action, text }); setText(""); router.refresh(); }
        catch (e) { setErr((e as Error).message); }
      });
    }}>
      <textarea aria-label={label} className={input} rows={rows} placeholder={placeholder} value={text} onChange={(e) => setText(e.target.value)} />
      <div className="flex items-center gap-2">
        <button className={btn[kind]} disabled={pending || text.trim().length < 2}>{pending ? "Sending…" : label}</button>
        {err && <span role="alert" className="text-xs text-bad">{err}</span>}
      </div>
    </form>
  );
}

/** Merge needs the "I have read the changes" tick; the server checks it again. */
export function MergeBox({ id, canMerge, why }: { id: string; canMerge: boolean; why?: string }) {
  const router = useRouter();
  const [ok, setOk] = useState(false);
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-col gap-3">
      {/* Blocked: say why first, and grey the tick + button out so nothing looks clickable (D-102). */}
      {!canMerge && why && <p role="status" className="rounded-lg border border-warn/40 bg-warn-soft px-3 py-2 text-xs font-medium text-warn">Can&apos;t merge yet: {why}</p>}
      <label className={`flex items-start gap-2.5 text-[13px] ${canMerge ? "" : "cursor-not-allowed opacity-50"}`}>
        <input type="checkbox" className="mt-0.5 size-4 accent-[var(--accent)]" checked={ok} onChange={(e) => setOk(e.target.checked)} disabled={!canMerge} />
        <span>I have read the changes and I’m happy for them to go into <span className="font-mono">main</span>.</span>
      </label>
      <button type="button" className={btn.primary} disabled={!ok || !canMerge || pending} style={!canMerge ? { cursor: "not-allowed" } : undefined} onClick={() => start(async () => {
        setErr("");
        try { await post(`/api/builds/${id}`, { action: "merge", confirmed: ok }); router.refresh(); }
        catch (e) { setErr((e as Error).message); }
      })}>{pending ? "Merging…" : "Merge into main"}</button>
      {err && <p role="alert" className="text-xs text-bad">{err}</p>}
      <p className="text-xs text-muted">Squash-merges the branch as one commit, copies changed docs back to <span className="font-mono">docs/</span>, and removes the build folder. Studio never pushes.</p>
    </div>
  );
}

export function RunHealth() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [err, setErr] = useState("");
  return (
    <span className="inline-flex items-center gap-2">
      {err && <span role="alert" className="text-xs text-bad">{err}</span>}
      <button type="button" className={btn.ghost} disabled={pending} onClick={() => start(async () => {
        setErr("");
        try { await post("/api/health", {}); router.refresh(); } catch (e) { setErr((e as Error).message); }
      })}>{pending ? "Running checks… (a few minutes)" : "Run checks"}</button>
    </span>
  );
}
