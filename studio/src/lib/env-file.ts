import fs from "node:fs";
import path from "node:path";
import { REPO_DIR } from "./config";

/*
 * The repo's .env, shared with the SMS Registry app (D-143, D-148). AI credentials (Claude Code token, Codex key /
 * token) live there, are read on every use (no restart) and can be saved from either app's Settings. Values must be
 * validated by the caller; this refuses quotes, spaces, $, backslashes and backticks so nothing else can be injected.
 */
const file = () => process.env.STUDIO_ENV_FILE || path.join(REPO_DIR, ".env");
const lineFor = (name: string) => new RegExp(`^[ \\t]*(?:export[ \\t]+)?${name}[ \\t]*=[ \\t]*([^\\r\\n]*)$`, "m");

/** The value in .env ("" = set but empty, i.e. none), or undefined when there's no file or no line. */
export function readEnvValue(name: string): string | undefined {
  let text: string;
  try {
    text = fs.readFileSync(file(), "utf8");
  } catch {
    return undefined;
  }
  const m = text.match(lineFor(name));
  if (!m) return undefined;
  const raw = m[1].trim();
  const q = raw.match(/^"([^"]*)"|^'([^']*)'/);
  return q ? (q[1] ?? q[2]) : raw.replace(/\s+#.*$/, "");
}

/** .env value if the line exists, else the process environment; empty counts as none. */
export const envSecret = (name: string): string | null => (readEnvValue(name) ?? process.env[name]) || null;

export function writeEnvValue(name: string, value: string) {
  if (/["'\s\\$`]/.test(value)) throw new Error(`Refusing to write ${name}: it contains characters that aren't allowed.`);
  const f = file();
  let text = "";
  try {
    text = fs.readFileSync(f, "utf8");
  } catch {}
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const line = `${name}="${value}"`;
  const commented = new RegExp(`^[ \\t]*#[ \\t]*${name}[ \\t]*=[^\\r\\n]*$`, "m");
  if (lineFor(name).test(text)) text = text.replace(lineFor(name), line);
  else if (commented.test(text)) text = text.replace(commented, line);
  else text = (text.length && !text.endsWith("\n") ? text + eol : text) + line + eol;
  const tmp = `${f}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, text, { mode: 0o600 });
  fs.renameSync(tmp, f);
}
