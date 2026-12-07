"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ConnectionView, Mode } from "@/lib/connection";
import { btn, input } from "./styles";

const OPTIONS: { mode: Mode; title: string; body: string }[] = [
  { mode: "api", title: "API key", body: "Agents use an Anthropic API key. Spend is billed to that key's account." },
  { mode: "claude_code", title: "Claude Code", body: "Agents use the Claude Code sign-in on this computer (your Claude plan). No API key needed." },
];

async function post(body: object) {
  const r = await fetch("/api/settings", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? `Request failed (${r.status})`);
  return j;
}

/** Settings → Connection (D-096): pick API key or Claude Code for every build's agents. */
export function ConnectionSettings({ initial }: { initial: ConnectionView }) {
  const router = useRouter();
  const [view, setView] = useState(initial);
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const [test, setTest] = useState<{ ok: boolean; text: string } | null>(null);

  const run = async (what: string, body: object) => {
    setBusy(what); setErr(""); setTest(null);
    try {
      if (what === "test") setTest(await post(body));
      else { setView(await post(body)); router.refresh(); if (what === "saveKey") setKey(""); }
    } catch (e) { setErr((e as Error).message); }
    setBusy(null);
  };

  const keyLine = view.keySource === "app" ? `Saved here · ends ••••${view.keyLast4}` : view.keySource === "env" ? `From studio/.env.local · ends ••••${view.keyLast4}` : "No key yet.";
  const ccLine = view.claudeCode === true ? "Signed in on this computer." : view.claudeCode === false ? "Not signed in. Run claude in a terminal and sign in." : "Can't check the sign-in here. Use Test connection.";

  return (
    <div className="flex flex-col gap-3 text-[13px]">
      <p className="text-muted">Choose how build agents reach Claude ({view.model}). Only the active one is used. Saved on this computer only (studio/.data), never committed.</p>
      <div role="radiogroup" aria-label="How agents reach Claude" className="grid gap-3 md:grid-cols-2">
        {OPTIONS.map((o) => {
          const active = view.mode === o.mode;
          const good = o.mode === "api" ? !!view.keySource : view.claudeCode !== false;
          return (
            <button key={o.mode} type="button" role="radio" aria-checked={active} disabled={busy !== null}
              onClick={() => !active && run(`mode-${o.mode}`, { action: "mode", mode: o.mode })}
              className={`flex flex-col items-start gap-1.5 rounded-xl border p-4 text-left transition-colors disabled:cursor-wait ${active ? "border-accent bg-accent-soft" : "border-line2 hover:bg-raised"}`}>
              <span className="flex w-full items-center gap-2">
                <span aria-hidden className={`flex size-4 items-center justify-center rounded-full border-2 ${active ? "border-accent" : "border-line2"}`}>{active && <span className="size-2 rounded-full bg-accent" />}</span>
                <span className="text-sm font-semibold">{o.title}</span>
                {active && <span className="ml-auto rounded-full bg-accent px-2 py-0.5 text-[11px] font-bold text-on-accent">Active</span>}
                {busy === `mode-${o.mode}` && <span className="ml-auto text-xs text-muted">Saving…</span>}
              </span>
              <span className="text-muted">{o.body}</span>
              <span className={`font-medium ${good ? "text-ok" : "text-warn"}`}>{o.mode === "api" ? keyLine : ccLine}</span>
            </button>
          );
        })}
      </div>

      {view.mode === "claude_code" ? (
        <p className="rounded-xl border border-line bg-sunken px-4 py-3 text-muted">No API key needed. Agents use the Claude Code sign-in on this computer. To use an API key instead, choose API key above.</p>
      ) : (
        <form className="flex flex-col gap-2 rounded-xl border border-line p-4" onSubmit={(e) => { e.preventDefault(); run("saveKey", { action: "saveKey", apiKey: key }); }}>
          <label htmlFor="studio-key" className="text-sm font-semibold">API key</label>
          <p className="text-muted">Paste a key from console.anthropic.com. It&apos;s stored encrypted in studio/.data and never shown again. A key saved here is used instead of the one in studio/.env.local.</p>
          <div className="flex flex-wrap gap-2">
            <input id="studio-key" name="anthropic-api-key" type="text" autoComplete="off" spellCheck={false} autoCapitalize="off" data-1p-ignore data-lpignore="true" data-form-type="other" value={key} onChange={(e) => setKey(e.target.value)} placeholder="sk-ant-…" className={`${input} min-w-0 flex-[1_1_260px] [-webkit-text-security:disc]`} />
            <button type="submit" disabled={busy !== null || !key.trim()} className={btn.primary}>{busy === "saveKey" ? "Saving…" : view.keySource === "app" ? "Replace key" : "Save key"}</button>
            {view.keySource === "app" && <button type="button" disabled={busy !== null} onClick={() => run("removeKey", { action: "removeKey" })} className={btn.danger}>{busy === "removeKey" ? "Removing…" : "Remove saved key"}</button>}
          </div>
        </form>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" disabled={busy !== null} onClick={() => run("test", { action: "test" })} className={btn.ghost}>{busy === "test" ? "Testing…" : `Test connection (${OPTIONS.find((o) => o.mode === view.mode)!.title})`}</button>
        {test && <span role="status" className={`font-medium ${test.ok ? "text-ok" : "text-bad"}`}>● {test.text}</span>}
        {err && <span role="alert" className="font-medium text-bad">{err}</span>}
      </div>
    </div>
  );
}
