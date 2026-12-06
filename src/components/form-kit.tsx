"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { cn } from "@/lib/utils";

export type ApiError = { code: string; message: string; fields?: Record<string, string> };

/** Call our REST API from a form; on success refresh the server-rendered page. */
export function useApi() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  async function call<T = unknown>(method: string, url: string, body?: unknown): Promise<{ ok: true; data: T } | { ok: false; error: ApiError }> {
    setPending(true);
    setError(null);
    try {
      const isForm = body instanceof FormData;
      const res = await fetch(url, {
        method,
        headers: isForm || body === undefined ? undefined : { "content-type": "application/json" },
        body: isForm ? body : body === undefined ? undefined : JSON.stringify(body),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        const err: ApiError = data?.error ?? { code: "HTTP_" + res.status, message: "Request failed." };
        setError(err);
        return { ok: false, error: err };
      }
      router.refresh();
      return { ok: true, data: data as T };
    } catch {
      const err = { code: "NETWORK", message: "Couldn't reach the server. Check your connection." };
      setError(err);
      return { ok: false, error: err };
    } finally {
      setPending(false);
    }
  }
  return { call, pending, error, setError };
}

export function FormError({ error }: { error: ApiError | null }) {
  if (!error) return null;
  return (
    <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
      {error.message}
    </p>
  );
}

export function FormSuccess({ message }: { message: string | null }) {
  if (!message) return null;
  return <p role="status" className="rounded-md border border-emerald-600/30 bg-emerald-600/10 px-3 py-2 text-sm text-emerald-700 dark:text-emerald-400">{message}</p>;
}

export function Field({ label, name, error, hint, children, className }: { label: string; name: string; error?: ApiError | null; hint?: string; children: React.ReactNode; className?: string }) {
  const msg = error?.fields?.[name];
  return (
    <div className={cn("grid gap-1.5", className)}>
      <label htmlFor={name} className="text-sm font-medium">{label}</label>
      {children}
      {msg ? <p className="text-xs text-destructive">{msg}</p> : hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

/** Native select styled like the shadcn input: accessible, form-friendly, no portal. */
export function NativeSelect({ className, ...props }: React.ComponentProps<"select">) {
  return (
    <select
      {...props}
      className={cn(
        "h-8 w-full rounded-lg border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30",
        className,
      )}
    />
  );
}

/** FormData → plain object of strings (empty fields dropped). */
export function formToObject(form: HTMLFormElement) {
  const out: Record<string, string> = {};
  new FormData(form).forEach((v, k) => {
    if (typeof v === "string" && v.trim() !== "") out[k] = v.trim();
  });
  return out;
}
