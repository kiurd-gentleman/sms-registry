/*
 * HTTP client for the API tests (D-149). Talks to a RUNNING app (npm run dev / npm start / Docker) over real HTTP,
 * with a cookie jar per signed-in user, exactly like the browser does. Base URL: API_BASE_URL (default localhost:3000).
 */
export const BASE = (process.env.API_BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");

export const DEMO = {
  staff: { email: "registry@example.edu", password: "password" },
};

/** Parsed JSON from the API. Untyped on purpose: the tests check the shape at runtime, as a client would. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Json = any;
export type Res<T = Json> = { status: number; body: T; headers: Headers };

export class Client {
  private cookie = "";
  constructor(public label = "anonymous") {}

  async req<T = Json>(method: string, path: string, body?: unknown, opts: { form?: FormData; headers?: Record<string, string> } = {}): Promise<Res<T>> {
    const headers: Record<string, string> = { origin: BASE, ...opts.headers };
    if (this.cookie) headers.cookie = this.cookie;
    let payload: BodyInit | undefined;
    if (opts.form) payload = opts.form;
    else if (body !== undefined) {
      headers["content-type"] = "application/json";
      payload = typeof body === "string" ? body : JSON.stringify(body);
    }
    const r = await fetch(`${BASE}${path}`, { method, headers, body: payload, redirect: "manual" });
    const set = r.headers.get("set-cookie");
    if (set) {
      const m = set.match(/sms_session=([^;]*)/);
      if (m) this.cookie = m[1] ? `sms_session=${m[1]}` : "";
    }
    const text = await r.text();
    let parsed: unknown = text;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {}
    return { status: r.status, body: parsed as T, headers: r.headers };
  }

  get = <T = Json>(p: string) => this.req<T>("GET", p);
  post = <T = Json>(p: string, b?: unknown) => this.req<T>("POST", p, b);
  put = <T = Json>(p: string, b?: unknown) => this.req<T>("PUT", p, b);
  patch = <T = Json>(p: string, b?: unknown) => this.req<T>("PATCH", p, b);

  /** The session cookie's value, so a browser test can start already signed in as this user. */
  sessionCookie() {
    return this.cookie.replace(/^sms_session=/, "");
  }

  async login(email: string, password: string) {
    const r = await this.post("/api/auth/login", { email, password });
    if (r.status !== 200) throw new Error(`Sign-in failed for ${email}: ${r.status} ${JSON.stringify(r.body)}`);
    this.label = email;
    return this;
  }
}

/** Fail fast with a clear message when no app is running. */
export async function requireServer() {
  try {
    const r = await fetch(`${BASE}/api/session`);
    if (r.status >= 500) throw new Error(`status ${r.status}`);
  } catch (e) {
    throw new Error(`No SMS Registry app at ${BASE} (${e instanceof Error ? e.message : e}). Start it first: npm run dev, or docker compose up -d. Set API_BASE_URL for another address.`);
  }
}

export const uid = () => Math.random().toString(36).slice(2, 8).toUpperCase();
export const today = () => new Date().toISOString().slice(0, 10);

/** A real (minimal) PDF and a text file pretending to be one. */
export const pdfBytes = (n = "x") => Buffer.from(`%PDF-1.4\n% ${n}\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n`, "latin1");
export const fakePdf = () => Buffer.from("This is not really a PDF.", "utf8");
export function fileForm(bytes: Buffer, name: string, type = "application/pdf") {
  const f = new FormData();
  f.append("file", new Blob([new Uint8Array(bytes)], { type }), name);
  return f;
}
