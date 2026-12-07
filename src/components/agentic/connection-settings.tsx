"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { btnPrimary, btnSecondary, field } from "./bits";

type Mode = "api" | "claude_code";
export type ConnectionView = {
  mode: Mode;
  keySource: "app" | "env" | null;
  keyLast4: string | null;
  savedKeyUnreadable: boolean;
  claudeCode: boolean | null;
  /** Last 4 of CLAUDE_CODE_OAUTH_TOKEN in .env (D-143), null when none. */
  tokenLast4: string | null;
  model: string;
};

/*
 * Secret fields are plain text inputs masked with CSS, not type="password" (D-142): Chrome treats a password field
 * as the sign-in password and offers to overwrite the staff member's saved login with the key. The data-* flags keep
 * 1Password / LastPass out too.
 */
const secretInput = {
  type: "text",
  autoComplete: "off",
  spellCheck: false,
  autoCapitalize: "off",
  "data-1p-ignore": true,
  "data-lpignore": "true",
  "data-form-type": "other",
} as const;
const masked = "[-webkit-text-security:disc]";

const OPTIONS: { mode: Mode; title: string; body: string }[] = [
  { mode: "api", title: "API key", body: "Uses an Anthropic API key. Questions are billed to that key's account. Works wherever the Registry runs." },
  { mode: "claude_code", title: "Claude Code", body: "Uses the Claude Code sign-in on the computer the Registry runs on. Meant for running it on your own computer." },
];

/** Connection card on AI assistant → Settings (D-093). Pick API key or Claude Code; the active one answers questions. */
export function ConnectionSettings({ initial }: { initial: ConnectionView }) {
  const router = useRouter();
  const [view, setView] = useState(initial);
  const [key, setKey] = useState("");
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [test, setTest] = useState<{ ok: boolean; text: string } | null>(null);

  async function patch(body: object, what: string) {
    setBusy(what);
    setError(null);
    setTest(null);
    try {
      const res = await fetch("/api/ai/settings", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.fields?.apiKey ?? data.error?.fields?.token ?? data.error?.message ?? "Couldn't save.");
      setView(data);
      router.refresh();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save.");
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function runTest() {
    setBusy("test");
    setError(null);
    setTest(null);
    try {
      const res = await fetch("/api/ai/settings/test", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message ?? "Test failed.");
      setTest(data.ok ? { ok: true, text: `Working. Claude replied “${data.reply}”.` } : { ok: false, text: data.error });
    } catch (e) {
      setTest({ ok: false, text: e instanceof Error ? e.message : "Test failed." });
    } finally {
      setBusy(null);
    }
  }

  const keyLine =
    view.savedKeyUnreadable ? "The saved key can't be read any more (the server secret changed). Save it again."
    : view.keySource === "app" ? `Saved here · ends ••••${view.keyLast4}`
    : view.keySource === "env" ? `From the server's settings file (.env) · ends ••••${view.keyLast4}`
    : "No key yet.";
  const ccLine =
    view.tokenLast4 ? `Token in .env · ends ••••${view.tokenLast4}`
    : view.claudeCode === true ? "Signed in on this computer."
    : view.claudeCode === false ? "Not signed in. Paste a token below."
    : "Can't check the sign-in on this computer. Use Test connection.";

  return (
    <div className="mt-3 flex flex-col gap-3">
      <div role="radiogroup" aria-label="How the agents reach Claude" className="grid gap-3 md:grid-cols-2">
        {OPTIONS.map((o) => {
          const active = view.mode === o.mode;
          return (
            <button
              key={o.mode}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={busy !== null}
              onClick={() => !active && patch({ action: "mode", mode: o.mode }, `mode-${o.mode}`)}
              className={`flex flex-col items-start gap-1.5 rounded-xl border p-4 text-left transition-colors disabled:cursor-wait ${active ? "border-ag-accent bg-ag-accent-soft" : "border-ag-line2 hover:bg-ag-sunken"}`}
            >
              <span className="flex w-full items-center gap-2">
                <span aria-hidden className={`flex size-4 items-center justify-center rounded-full border-2 ${active ? "border-ag-accent" : "border-ag-line2"}`}>
                  {active && <span className="size-2 rounded-full bg-ag-accent" />}
                </span>
                <span className="text-[15px] font-semibold">{o.title}</span>
                {active && <span className="ml-auto rounded-full bg-ag-accent px-2 py-0.5 text-[11px] font-bold text-ag-on-accent">Active</span>}
                {busy === `mode-${o.mode}` && <span className="ml-auto text-[12px] text-ag-muted">Saving…</span>}
              </span>
              <span className="text-[13px] text-ag-muted">{o.body}</span>
              <span className={`text-[13px] font-medium ${(o.mode === "api" ? view.keySource && !view.savedKeyUnreadable : view.claudeCode !== false) ? "text-ag-ok" : "text-ag-warn"}`}>
                {o.mode === "api" ? keyLine : ccLine}
              </span>
            </button>
          );
        })}
      </div>

      {view.mode === "claude_code" ? (
        <form
          className="flex flex-col gap-2 rounded-xl border border-ag-line p-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await patch({ action: "saveToken", token }, "saveToken")) setToken("");
          }}
        >
          <label htmlFor="ai-token" className="text-[14px] font-semibold">Claude Code token <span className="font-normal text-ag-muted">(optional)</span></label>
          <p className="text-[13px] text-ag-muted">
            Needed only where this computer&apos;s Claude Code sign-in can&apos;t be seen, e.g. when the Registry runs in Docker.
            Run <code className="rounded bg-ag-sunken px-1">claude setup-token</code> in a terminal on your computer, approve it in the browser, and paste the token it prints (starts with <code className="rounded bg-ag-sunken px-1">sk-ant-oat</code>).
            It uses your Claude subscription. It&apos;s saved to the server&apos;s <code className="rounded bg-ag-sunken px-1">.env</code> file as <code className="rounded bg-ag-sunken px-1">CLAUDE_CODE_OAUTH_TOKEN</code>, works straight away (no restart) and is never shown here again.
          </p>
          <div className="flex flex-wrap gap-2">
            <input id="ai-token" name="claude-code-token" {...secretInput} value={token} onChange={(e) => setToken(e.target.value)} placeholder="sk-ant-oat…" className={`${field} ${masked} min-w-0 flex-[1_1_280px]`} />
            <button type="submit" disabled={busy !== null || token.trim().length === 0} className={btnPrimary}>{busy === "saveToken" ? "Saving…" : view.tokenLast4 ? "Replace token" : "Save token"}</button>
            {view.tokenLast4 && (
              <button type="button" disabled={busy !== null} onClick={() => patch({ action: "removeToken" }, "removeToken")} className={btnSecondary}>{busy === "removeToken" ? "Removing…" : "Remove token"}</button>
            )}
          </div>
        </form>
      ) : (
      <form
        className="flex flex-col gap-2 rounded-xl border border-ag-line p-4"
        onSubmit={async (e) => {
          e.preventDefault();
          if (await patch({ action: "saveKey", apiKey: key }, "saveKey")) setKey("");
        }}
      >
        <label htmlFor="ai-key" className="text-[14px] font-semibold">API key</label>
        <p className="text-[13px] text-ag-muted">Paste a key from console.anthropic.com. It&apos;s stored encrypted and never shown again. A key saved here is used instead of the one in .env.</p>
        <div className="flex flex-wrap gap-2">
          <input id="ai-key" name="anthropic-api-key" {...secretInput} value={key} onChange={(e) => setKey(e.target.value)} placeholder="sk-ant-api…" className={`${field} ${masked} min-w-0 flex-[1_1_280px]`} />
          <button type="submit" disabled={busy !== null || key.trim().length === 0} className={btnPrimary}>{busy === "saveKey" ? "Saving…" : view.keySource === "app" ? "Replace key" : "Save key"}</button>
          {view.keySource === "app" && (
            <button type="button" disabled={busy !== null} onClick={() => patch({ action: "removeKey" }, "removeKey")} className={btnSecondary}>{busy === "removeKey" ? "Removing…" : "Remove saved key"}</button>
          )}
        </div>
      </form>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" disabled={busy !== null} onClick={runTest} className={btnSecondary}>{busy === "test" ? "Testing…" : `Test connection (${OPTIONS.find((o) => o.mode === view.mode)!.title})`}</button>
        {test && <span role="status" className={`text-[14px] font-medium ${test.ok ? "text-ag-ok" : "text-ag-bad"}`}>{test.ok ? "● " : "● "}{test.text}</span>}
        {error && <span role="alert" className="text-[14px] font-medium text-ag-bad">{error}</span>}
      </div>
    </div>
  );
}
