"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ConnectionView, Mode } from "@/lib/connection";
import { btn, input } from "./styles";

/*
 * Settings → Connection (D-096, redesigned D-148 to match the Registry's AI Settings, D-146): status first with the
 * test beside it, one plain list of options, setup under the chosen one. Secrets are plain text inputs masked with CSS
 * (not type="password", so the browser doesn't offer to save them as a password, D-142).
 */
const OPTIONS: { mode: Mode; title: string; body: string }[] = [
  { mode: "claude_code", title: "Claude subscription", body: "Agents use a Claude Pro or Max plan through Claude Code. No charge per step." },
  { mode: "api", title: "Claude API key", body: "Agents use an Anthropic API key. Spend is billed to that key's account." },
  { mode: "codex", title: "OpenAI Codex", body: "Agents use OpenAI Codex, with an OpenAI API key or a ChatGPT plan." },
];
const NAME: Record<Mode, string> = { claude_code: "Claude subscription", api: "Claude API key", codex: "OpenAI Codex" };
const secretProps = { type: "text", autoComplete: "off", spellCheck: false, autoCapitalize: "off", "data-1p-ignore": true, "data-lpignore": "true", "data-form-type": "other" } as const;
const mono = "rounded bg-sunken px-1 font-mono text-[12px]";

async function post(body: object) {
  const r = await fetch("/api/settings", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? `Request failed (${r.status})`);
  return j;
}

export function ConnectionSettings({ initial, status }: { initial: ConnectionView; status: { ready: boolean; how: string } }) {
  const router = useRouter();
  const [view, setView] = useState(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const [test, setTest] = useState<{ ok: boolean; text: string } | null>(null);

  const run = async (what: string, body: object) => {
    setBusy(what); setErr(""); setTest(null);
    try {
      if (what === "test") setTest(await post(body));
      else { setView(await post(body)); router.refresh(); }
      return true;
    } catch (e) {
      setErr((e as Error).message);
      return false;
    } finally {
      setBusy(null);
    }
  };

  const ready: Record<Mode, boolean> = {
    claude_code: view.claudeCode !== false,
    api: !!view.keySource,
    codex: !!(view.codexKeyLast4 || view.codexTokenLast4),
  };
  const needs: Record<Mode, string> = { claude_code: "Needs a token", api: "Needs a key", codex: "Needs a key or token" };
  const model = view.mode === "codex" ? (view.codexModel ?? "Codex's default model") : view.model;
  const live = ready[view.mode] && status.ready;

  return (
    <div className="flex flex-col gap-5 text-[13px]">
      {/* 1. Is it working? */}
      <div className={`flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl px-4 py-3 ${live ? "bg-ok-soft" : "bg-warn-soft"}`}>
        <div className="min-w-0 flex-[1_1_300px]">
          <p className="text-sm font-semibold">
            <span aria-hidden className={`mr-2 inline-block size-2 rounded-full align-middle ${live ? "bg-ok" : "bg-warn"}`} />
            {live ? `Agents use ${NAME[view.mode]}` : "Agents can't start yet"}
          </p>
          <p className="text-muted">{live ? <>Model: <span className="font-mono">{model}</span></> : !ready[view.mode] ? `Finish setting up ${NAME[view.mode]} below, or choose another option.` : status.how}</p>
        </div>
        <button type="button" disabled={busy !== null} onClick={() => run("test", { action: "test" })} className={`${btn.ghost} bg-panel`}>
          {busy === "test" ? "Testing…" : "Test connection"}
        </button>
        {test && <p role="status" className={`w-full font-medium ${test.ok ? "text-ok" : "text-bad"}`}>{test.text}</p>}
      </div>

      {/* 2. Which AI runs the agents */}
      <fieldset className="min-w-0">
        <legend className="text-sm font-semibold">Which AI runs the build agents</legend>
        <p className="text-muted">Choosing one switches to it for the next build. Saved on this computer only, never committed.</p>
        <div role="radiogroup" aria-label="Which AI runs the build agents" className="mt-2.5 divide-y divide-line overflow-hidden rounded-xl border border-line">
          {OPTIONS.map((o) => {
            const active = view.mode === o.mode;
            return (
              <div key={o.mode} className={active ? "bg-accent-soft" : undefined}>
                <button
                  type="button" role="radio" aria-checked={active} disabled={busy !== null && !active}
                  onClick={() => !active && run(`mode-${o.mode}`, { action: "mode", mode: o.mode })}
                  className={`flex w-full items-start gap-3 px-4 py-3 text-left transition-colors disabled:cursor-wait ${active ? "cursor-default" : "hover:bg-raised"}`}
                >
                  <span aria-hidden className={`mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border-2 ${active ? "border-accent" : "border-line2"}`}>
                    {active && <span className="size-2 rounded-full bg-accent" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                      <span className="text-sm font-semibold">{o.title}</span>
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${ready[o.mode] ? "bg-ok-soft text-ok" : "bg-warn-soft text-warn"}`}>
                        {busy === `mode-${o.mode}` ? "Switching…" : ready[o.mode] ? (active ? "In use" : "Ready") : needs[o.mode]}
                      </span>
                    </span>
                    <span className="mt-0.5 block text-muted">{o.body}</span>
                  </span>
                </button>
                {active && (
                  <div className="flex flex-col gap-4 border-t border-line bg-panel px-4 py-4 sm:pl-11">
                    {o.mode === "claude_code" && (
                      <>
                        {!view.tokenLast4 && view.claudeCode === true && <p>Claude Code is already signed in on this computer, so there&apos;s nothing to add. A token is only needed when Dev Studio runs somewhere else, for example in Docker.</p>}
                        <Secret id="studio-token" label="Claude Code token" saved={view.tokenLast4} savedText="Token saved" placeholder="sk-ant-oat…" busy={busy} save="saveToken" remove="removeToken"
                          onSave={(v) => run("saveToken", { action: "saveToken", token: v })} onRemove={() => run("removeToken", { action: "removeToken" })} />
                        <Steps title="How to get a token">
                          <li>In a terminal on this computer, run <code className={mono}>claude setup-token</code>.</li>
                          <li>Approve the request in the browser window that opens.</li>
                          <li>Paste the token it shows (it starts with <code className={mono}>sk-ant-oat</code>) above.</li>
                        </Steps>
                        <Technical>Saved to the repo&apos;s <code className={mono}>.env</code> as <code className={mono}>CLAUDE_CODE_OAUTH_TOKEN</code>, shared with the Registry app and used straight away.</Technical>
                      </>
                    )}
                    {o.mode === "api" && (
                      <>
                        {view.keySource === "env" && <p>A key ending <span className="font-mono">••••{view.keyLast4}</span> is set in <code className={mono}>studio/.env.local</code>. Saving one here replaces it.</p>}
                        <Secret id="studio-key" label="Anthropic API key" saved={view.keySource === "app" ? view.keyLast4 : null} savedText="Key saved" placeholder="sk-ant-api…" busy={busy} save="saveKey" remove="removeKey"
                          onSave={(v) => run("saveKey", { action: "saveKey", apiKey: v })} onRemove={() => run("removeKey", { action: "removeKey" })} />
                        <Steps title="How to get a key">
                          <li>Sign in at <span className="font-medium">console.anthropic.com</span> and open <span className="font-medium">API keys</span>.</li>
                          <li>Create a key and paste it above.</li>
                        </Steps>
                        <Technical>Encrypted in <code className={mono}>studio/.data</code> with a key only this computer has. Never committed.</Technical>
                      </>
                    )}
                    {o.mode === "codex" && (
                      <>
                        <p className="rounded-lg border border-warn/40 bg-warn-soft px-3 py-2 text-text">
                          <span className="font-semibold">Guardrails work differently with Codex.</span> Claude agents are checked before every action. Codex can&apos;t be, so after each step Dev Studio checks every file Codex changed against the rules below and puts back anything not allowed. Codex runs with no network and can only write inside the build folder; there&apos;s no list of allowed commands, and spend isn&apos;t tracked in dollars.
                        </p>
                        <p>Add <span className="font-semibold">one</span> of these. If both are saved, the API key is used.</p>
                        <Secret id="studio-codex-key" label="OpenAI API key" hint="Pay per use. From platform.openai.com → API keys." saved={view.codexKeyLast4} savedText="Key saved" placeholder="sk-…" busy={busy} save="saveCodexKey" remove="removeCodexKey"
                          onSave={(v) => run("saveCodexKey", { action: "saveCodexKey", key: v })} onRemove={() => run("removeCodexKey", { action: "removeCodexKey" })} />
                        <Secret id="studio-codex-token" label="Codex access token" hint="Uses a ChatGPT plan. On business plans an admin may need to allow access tokens." saved={view.codexTokenLast4} savedText="Token saved" placeholder="Access token" busy={busy} save="saveCodexToken" remove="removeCodexToken"
                          onSave={(v) => run("saveCodexToken", { action: "saveCodexToken", token: v })} onRemove={() => run("removeCodexToken", { action: "removeCodexToken" })} />
                        <Technical>Saved to the repo&apos;s <code className={mono}>.env</code> as <code className={mono}>CODEX_API_KEY</code> / <code className={mono}>CODEX_ACCESS_TOKEN</code>, shared with the Registry app. Model: {view.codexModel ?? "Codex's default"} (set <code className={mono}>AI_CODEX_MODEL</code> in .env).</Technical>
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </fieldset>

      {err && <p role="alert" className="font-medium text-bad">{err}</p>}
    </div>
  );
}

function Secret(p: {
  id: string; label: string; hint?: string; saved: string | null; savedText: string; placeholder: string; busy: string | null; save: string; remove: string;
  onSave: (v: string) => Promise<boolean>; onRemove: () => Promise<boolean>;
}) {
  const [value, setValue] = useState("");
  const [editing, setEditing] = useState(false);
  const showInput = !p.saved || editing;
  return (
    <div className="flex flex-col gap-1.5">
      {showInput ? <label htmlFor={p.id} className="text-sm font-semibold">{p.label}</label> : <p className="text-sm font-semibold">{p.label}</p>}
      {p.hint && <p className="-mt-1 text-muted">{p.hint}</p>}
      {showInput ? (
        <form className="flex flex-wrap gap-2" onSubmit={async (e) => { e.preventDefault(); if (await p.onSave(value)) { setValue(""); setEditing(false); } }}>
          <input id={p.id} name={p.id} {...secretProps} value={value} onChange={(e) => setValue(e.target.value)} placeholder={p.placeholder} className={`${input} min-w-0 flex-[1_1_260px] [-webkit-text-security:disc]`} />
          <button type="submit" disabled={p.busy !== null || value.trim().length === 0} className={btn.primary}>{p.busy === p.save ? "Saving…" : "Save"}</button>
          {editing && <button type="button" onClick={() => { setEditing(false); setValue(""); }} className={btn.ghost}>Cancel</button>}
        </form>
      ) : (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <span className="flex w-full min-w-0 items-center gap-2 sm:w-auto sm:flex-1">
            <svg aria-hidden viewBox="0 0 16 16" className="size-4 shrink-0 text-ok" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3.5 8.5l3 3 6-7" /></svg>
            <span className="min-w-0">{p.savedText} · ends <span className="font-mono whitespace-nowrap">••••{p.saved}</span></span>
          </span>
          <button type="button" disabled={p.busy !== null} onClick={() => setEditing(true)} className={btn.ghost}>Replace</button>
          <button type="button" disabled={p.busy !== null} onClick={p.onRemove} className={btn.danger}>{p.busy === p.remove ? "Removing…" : "Remove"}</button>
        </div>
      )}
    </div>
  );
}

function Steps({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <details>
      <summary className="w-fit cursor-pointer font-medium text-accent hover:underline">{title}</summary>
      <ol className="mt-2 flex list-decimal flex-col gap-1 pl-5">{children}</ol>
    </details>
  );
}

function Technical({ children }: { children: React.ReactNode }) {
  return (
    <details className="text-xs text-muted">
      <summary className="w-fit cursor-pointer hover:text-text">Technical details</summary>
      <p className="mt-1.5 max-w-[75ch]">{children}</p>
    </details>
  );
}
