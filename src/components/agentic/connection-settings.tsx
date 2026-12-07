"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { CircleAlert, CircleCheck, KeyRound, LoaderCircle } from "lucide-react";
import { btnPrimary, btnSecondary, field } from "./bits";

type Mode = "api" | "claude_code" | "codex";
export type ConnectionView = {
  mode: Mode;
  keySource: "app" | "env" | null;
  keyLast4: string | null;
  savedKeyUnreadable: boolean;
  claudeCode: boolean | null;
  /** Last 4 of CLAUDE_CODE_OAUTH_TOKEN in .env (D-143), null when none. */
  tokenLast4: string | null;
  /** Last 4 of CODEX_API_KEY / CODEX_ACCESS_TOKEN in .env (D-144). */
  codexKeyLast4: string | null;
  codexTokenLast4: string | null;
  model: string;
  codexModel: string | null;
};
/** Server-side verdict (aiStatus): whether asking is on right now, and why not. */
export type ConnectionStatus = { enabled: true } | { enabled: false; why: string };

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
const code = "rounded bg-ag-sunken px-1 font-mono text-[12.5px]";
/** Destructive variant of btnSecondary: red text, red-tint hover (DESIGN.md: destructive is a tint, never solid red). */
const btnRemove = btnSecondary.replace("text-ag-text", "text-ag-bad").replace("hover:bg-ag-sunken", "hover:bg-ag-bad-soft");

/** The three ways to reach an AI, in plain words (D-093, D-144, D-146). Most likely first. */
const OPTIONS: { mode: Mode; title: string; body: string }[] = [
  { mode: "claude_code", title: "Claude subscription", body: "Uses a Claude Pro or Max plan through Claude Code. No charge per question." },
  { mode: "api", title: "Claude API key", body: "Pay per question through an Anthropic account." },
  { mode: "codex", title: "OpenAI Codex", body: "Uses OpenAI instead of Claude, with an OpenAI API key or a ChatGPT plan." },
];
const NAME: Record<Mode, string> = { claude_code: "Claude subscription", api: "Claude API key", codex: "OpenAI Codex" };

/** Connection card on AI assistant → Settings (D-093, redesigned D-146). One list; setup opens under the chosen option. */
export function ConnectionSettings({ initial, status }: { initial: ConnectionView; status: ConnectionStatus }) {
  const router = useRouter();
  const [view, setView] = useState(initial);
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
      if (!res.ok) throw new Error(data.error?.fields?.apiKey ?? data.error?.fields?.token ?? data.error?.fields?.key ?? data.error?.message ?? "Couldn't save.");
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
      setTest(data.ok ? { ok: true, text: `It works. The AI replied “${data.reply}”.` } : { ok: false, text: data.error });
    } catch (e) {
      setTest({ ok: false, text: e instanceof Error ? e.message : "Test failed." });
    } finally {
      setBusy(null);
    }
  }

  const ready: Record<Mode, boolean> = {
    claude_code: view.claudeCode !== false,
    api: !!view.keySource && !view.savedKeyUnreadable,
    codex: !!(view.codexKeyLast4 || view.codexTokenLast4),
  };
  const needs: Record<Mode, string> = { claude_code: "Needs a token", api: "Needs a key", codex: "Needs a key or token" };
  const model = view.mode === "codex" ? (view.codexModel ?? "Codex's default model") : view.model;

  return (
    <div className="mt-4 flex flex-col gap-5">
      {/* 1. Is it working? */}
      <div className={`flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl px-4 py-3 ${status.enabled ? "bg-ag-ok-soft" : "bg-ag-warn-soft"}`}>
        <div className="flex min-w-0 flex-[1_1_320px] items-start gap-2.5">
          {status.enabled ? <CircleCheck className="mt-0.5 size-5 shrink-0 text-ag-ok" aria-hidden /> : <CircleAlert className="mt-0.5 size-5 shrink-0 text-ag-warn" aria-hidden />}
          <div className="min-w-0">
            <p className="text-[15px] font-semibold text-ag-text">{status.enabled ? `Connected through ${NAME[view.mode]}` : "Not connected"}</p>
            <p className="text-[13px] text-ag-muted">{status.enabled ? (
                <>
                  Model: <span className="tabular-nums">{model}</span>
                </>
              ) : !ready[view.mode] ? (
                `Finish setting up ${NAME[view.mode]} below, or choose another option.`
              ) : (
                status.why
              )}</p>
          </div>
        </div>
        <button type="button" disabled={busy !== null} onClick={runTest} className={`${btnSecondary} gap-2 bg-ag-surface`}>
          {busy === "test" && <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />}
          {busy === "test" ? "Testing…" : "Test connection"}
        </button>
        {test && <p role="status" className={`w-full text-[14px] font-medium ${test.ok ? "text-ag-ok" : "text-ag-bad"}`}>{test.text}</p>}
      </div>

      {/* 2. Which AI answers questions */}
      <fieldset className="min-w-0">
        <legend className="text-[15px] font-semibold text-ag-text">Which AI answers questions</legend>
        <p className="text-[13px] text-ag-muted">Choosing one switches to it straight away. Only one is used at a time.</p>
        <div role="radiogroup" aria-label="Which AI answers questions" className="mt-2.5 divide-y divide-ag-line overflow-hidden rounded-xl border border-ag-line">
          {OPTIONS.map((o) => {
            const active = view.mode === o.mode;
            return (
              <div key={o.mode} className={active ? "bg-ag-accent-soft" : undefined}>
                <button
                  type="button"
                  role="radio"
                  aria-checked={active}
                  disabled={busy !== null && !active}
                  onClick={() => !active && patch({ action: "mode", mode: o.mode }, `mode-${o.mode}`)}
                  className={`flex w-full items-start gap-3 px-4 py-3.5 text-left transition-colors disabled:cursor-wait ${active ? "cursor-default" : "hover:bg-ag-sunken"}`}
                >
                  <span aria-hidden className={`mt-0.5 flex size-[18px] shrink-0 items-center justify-center rounded-full border-2 ${active ? "border-ag-accent" : "border-ag-line2"}`}>
                    {active && <span className="size-2 rounded-full bg-ag-accent" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    {/* Chip sits beside the name and wraps under it on narrow screens, so the description keeps full width. */}
                    <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                      <span className="text-[15px] font-semibold text-ag-text">{o.title}</span>
                      <span className={`rounded-full px-2 py-0.5 text-[12px] font-medium ${ready[o.mode] ? "bg-ag-ok-soft text-ag-ok" : "bg-ag-warn-soft text-ag-warn"}`}>
                        {busy === `mode-${o.mode}` ? "Switching…" : ready[o.mode] ? (active ? "In use" : "Ready") : needs[o.mode]}
                      </span>
                    </span>
                    <span className="mt-0.5 block text-[13px] text-ag-muted">{o.body}</span>
                  </span>
                </button>

                {/* 3. Setup for the chosen option, right under it */}
                {active && (
                  <div className="flex flex-col gap-4 border-t border-ag-line bg-ag-surface px-4 py-4 sm:pl-[46px]">
                    {o.mode === "claude_code" && <ClaudeSubscriptionSetup view={view} busy={busy} patch={patch} />}
                    {o.mode === "api" && <ClaudeKeySetup view={view} busy={busy} patch={patch} />}
                    {o.mode === "codex" && <CodexSetup view={view} busy={busy} patch={patch} />}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </fieldset>

      {error && <p role="alert" className="text-[14px] font-medium text-ag-bad">{error}</p>}
    </div>
  );
}

type SetupProps = { view: ConnectionView; busy: string | null; patch: (body: object, what: string) => Promise<boolean> };

function ClaudeSubscriptionSetup({ view, busy, patch }: SetupProps) {
  return (
    <>
      {!view.tokenLast4 && view.claudeCode === true && (
        <p className="text-[14px] text-ag-text">Claude Code is already signed in on the server computer, so there&apos;s nothing to add. A token is only needed when the Registry runs somewhere else, for example in Docker.</p>
      )}
      <Secret
        id="ai-token"
        label="Claude Code token"
        saved={view.tokenLast4}
        savedText="Token saved"
        placeholder="sk-ant-oat…"
        busy={busy}
        actions={{ save: "saveToken", remove: "removeToken" }}
        onSave={(v) => patch({ action: "saveToken", token: v }, "saveToken")}
        onRemove={() => patch({ action: "removeToken" }, "removeToken")}
      />
      <Steps title="How to get a token">
        <li>On a computer where Claude Code is installed, open a terminal and run <code className={code}>claude setup-token</code>.</li>
        <li>Approve the request in the browser window that opens.</li>
        <li>Copy the token it shows (it starts with <code className={code}>sk-ant-oat</code>) and paste it above.</li>
      </Steps>
      <Technical>
        Saved to the server&apos;s <code className={code}>.env</code> file as <code className={code}>CLAUDE_CODE_OAUTH_TOKEN</code> and used straight away, no restart. It&apos;s never shown again after saving.
      </Technical>
    </>
  );
}

function ClaudeKeySetup({ view, busy, patch }: SetupProps) {
  return (
    <>
      {view.keySource === "env" && (
        <p className="text-[14px] text-ag-text">
          A key ending <span className="font-mono tabular-nums">••••{view.keyLast4}</span> is set on the server. Saving one here replaces it for the assistant.
        </p>
      )}
      {view.savedKeyUnreadable && <p className="text-[14px] text-ag-warn">The saved key can&apos;t be read any more because the server&apos;s secret changed. Save it again.</p>}
      <Secret
        id="ai-key"
        label="Anthropic API key"
        saved={view.keySource === "app" ? view.keyLast4 : null}
        savedText="Key saved"
        placeholder="sk-ant-api…"
        busy={busy}
        actions={{ save: "saveKey", remove: "removeKey" }}
        onSave={(v) => patch({ action: "saveKey", apiKey: v }, "saveKey")}
        onRemove={() => patch({ action: "removeKey" }, "removeKey")}
      />
      <Steps title="How to get a key">
        <li>Sign in at <span className="font-medium">console.anthropic.com</span> and open <span className="font-medium">API keys</span>.</li>
        <li>Create a key and paste it above. Questions are billed to that account.</li>
      </Steps>
      <Technical>
        Stored encrypted in the Registry&apos;s database and never shown again. A key saved here is used instead of <code className={code}>ANTHROPIC_API_KEY</code> in <code className={code}>.env</code>.
      </Technical>
    </>
  );
}

function CodexSetup({ view, busy, patch }: SetupProps) {
  return (
    <>
      <p className="text-[14px] text-ag-text">
        Add <span className="font-semibold">one</span> of these. If both are saved, the API key is used.
      </p>
      <Secret
        id="codex-key"
        label="OpenAI API key"
        hint="Pay per question. From platform.openai.com → API keys."
        saved={view.codexKeyLast4}
        savedText="Key saved"
        placeholder="sk-…"
        busy={busy}
        actions={{ save: "saveCodexKey", remove: "removeCodexKey" }}
        onSave={(v) => patch({ action: "saveCodexKey", key: v }, "saveCodexKey")}
        onRemove={() => patch({ action: "removeCodexKey" }, "removeCodexKey")}
      />
      <Secret
        id="codex-token"
        label="Codex access token"
        hint="Uses a ChatGPT plan. On business plans an admin may need to allow access tokens."
        saved={view.codexTokenLast4}
        savedText="Token saved"
        placeholder="Access token"
        busy={busy}
        actions={{ save: "saveCodexToken", remove: "removeCodexToken" }}
        onSave={(v) => patch({ action: "saveCodexToken", token: v }, "saveCodexToken")}
        onRemove={() => patch({ action: "removeCodexToken" }, "removeCodexToken")}
      />
      <Technical>
        Saved to the server&apos;s <code className={code}>.env</code> file as <code className={code}>CODEX_API_KEY</code> / <code className={code}>CODEX_ACCESS_TOKEN</code> and used straight away. Model: {view.codexModel ?? "Codex's default"}; change it with{" "}
        <code className={code}>AI_CODEX_MODEL</code>.
      </Technical>
    </>
  );
}

/**
 * One secret. Saved: a calm "Token saved · ends ••••1234" line with Replace and Remove. The input appears only when
 * nothing is saved or the user picks Replace, so there's never a greyed-out button next to an empty box.
 */
function Secret(p: {
  id: string;
  label: string;
  hint?: string;
  saved: string | null;
  savedText: string;
  placeholder: string;
  busy: string | null;
  actions: { save: string; remove: string };
  onSave: (value: string) => Promise<boolean>;
  onRemove: () => Promise<boolean>;
}) {
  const [value, setValue] = useState("");
  const [editing, setEditing] = useState(false);
  const showInput = !p.saved || editing;

  return (
    <div className="flex flex-col gap-1.5">
      {showInput ? (
        <label htmlFor={p.id} className="text-[14px] font-semibold text-ag-text">
          {p.label}
        </label>
      ) : (
        <p className="text-[14px] font-semibold text-ag-text">{p.label}</p>
      )}
      {p.hint && <p className="-mt-1 text-[13px] text-ag-muted">{p.hint}</p>}
      {showInput ? (
        <form
          className="flex flex-wrap gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await p.onSave(value)) {
              setValue("");
              setEditing(false);
            }
          }}
        >
          <input id={p.id} name={p.id} {...secretInput} value={value} onChange={(e) => setValue(e.target.value)} placeholder={p.placeholder} className={`${field} ${masked} min-w-0 flex-[1_1_280px]`} />
          <button type="submit" disabled={p.busy !== null || value.trim().length === 0} className={btnPrimary}>
            {p.busy === p.actions.save ? "Saving…" : "Save"}
          </button>
          {editing && (
            <button
              type="button"
              onClick={() => {
                setEditing(false);
                setValue("");
              }}
              className={btnSecondary}
            >
              Cancel
            </button>
          )}
        </form>
      ) : (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          {/* Full width on phones (buttons wrap below), shares the row from sm up. */}
          <span className="flex w-full min-w-0 items-center gap-2 text-[14px] text-ag-text sm:w-auto sm:flex-1">
            <KeyRound className="size-4 shrink-0 text-ag-ok" aria-hidden />
            <span className="min-w-0">
              {p.savedText} · ends <span className="font-mono whitespace-nowrap tabular-nums">••••{p.saved}</span>
            </span>
          </span>
          <button type="button" disabled={p.busy !== null} onClick={() => setEditing(true)} className={btnSecondary}>
            Replace
          </button>
          <button type="button" disabled={p.busy !== null} onClick={p.onRemove} className={btnRemove}>
            {p.busy === p.actions.remove ? "Removing…" : "Remove"}
          </button>
        </div>
      )}
    </div>
  );
}

function Steps({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <details className="text-[14px]">
      <summary className="w-fit cursor-pointer font-medium text-ag-accent hover:underline">{title}</summary>
      <ol className="mt-2 flex list-decimal flex-col gap-1 pl-5 text-ag-text">{children}</ol>
    </details>
  );
}

function Technical({ children }: { children: React.ReactNode }) {
  return (
    <details className="text-[13px] text-ag-muted">
      <summary className="w-fit cursor-pointer hover:text-ag-text">Technical details</summary>
      <p className="mt-1.5 max-w-[75ch]">{children}</p>
    </details>
  );
}
