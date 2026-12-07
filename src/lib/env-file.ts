import fs from "node:fs";
import path from "node:path";

/*
 * Read and write single settings in the server's .env file (D-143). Used for the Claude Code token, which staff paste
 * in AI assistant → Settings: it goes to .env so the app and Dev Studio share one copy, and both read it from the file
 * on every use, so a change needs no restart. Values are written double-quoted; callers must validate them first
 * (no quotes, spaces or line breaks), so nothing else can be slipped into the file.
 */

/** The .env next to the app. APP_ENV_FILE overrides it (tests only). */
export const envFilePath = () => process.env.APP_ENV_FILE || path.resolve(process.cwd(), ".env");

const lineFor = (name: string) => new RegExp(`^[ \\t]*(?:export[ \\t]+)?${name}[ \\t]*=[ \\t]*([^\\r\\n]*)$`, "m");

/**
 * The value in .env: a string ("" = set but empty, i.e. explicitly none), or undefined when the file or the line
 * doesn't exist (then the caller falls back to the process environment).
 */
export function readEnvValue(name: string, file = envFilePath()): string | undefined {
  let text: string;
  try {
    text = fs.readFileSync(file, "utf8");
  } catch {
    return undefined;
  }
  const m = text.match(lineFor(name));
  if (!m) return undefined;
  const raw = m[1].trim();
  const quoted = raw.match(/^"([^"]*)"|^'([^']*)'/);
  return quoted ? (quoted[1] ?? quoted[2]) : raw.replace(/\s+#.*$/, "");
}

/** Set NAME="value" in .env: replaces the existing line (or a commented-out `# NAME=` example), else appends. */
export function writeEnvValue(name: string, value: string, file = envFilePath()) {
  if (/["'\s\\$`]/.test(value)) throw new Error(`Refusing to write ${name}: the value contains characters that aren't allowed.`);
  let text = "";
  try {
    text = fs.readFileSync(file, "utf8");
  } catch {
    // no .env yet: create it
  }
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const line = `${name}="${value}"`;
  const commented = new RegExp(`^[ \\t]*#[ \\t]*${name}[ \\t]*=[^\\r\\n]*$`, "m");
  if (lineFor(name).test(text)) text = text.replace(lineFor(name), line);
  else if (commented.test(text)) text = text.replace(commented, line);
  else text = (text.length && !text.endsWith("\n") ? text + eol : text) + line + eol;
  // Write a temp file and rename it over .env, so a crash can't leave a half-written file.
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, text, { mode: 0o600 });
  fs.renameSync(tmp, file);
}
