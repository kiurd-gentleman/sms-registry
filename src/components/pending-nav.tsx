"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { createContext, useContext, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * In-page data loads (D-153): filter forms, pagination and list tabs navigate through one shared transition,
 * so every table / list on the page can show a loader while the new rows arrive. The URL stays the source of
 * truth (D-071): filters are still ?q=…&status=…, bookmarkable and refresh-safe. Sidebar links are not routed
 * through here (they change page, not data).
 */
type Ctx = { pending: boolean; navigate: (href: string) => void };
const PendingCtx = createContext<Ctx | null>(null);

export function PendingNavProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const navigate = (href: string) => start(() => router.push(href));
  return <PendingCtx.Provider value={{ pending, navigate }}>{children}</PendingCtx.Provider>;
}

/** True while a filter / page change started on this page is loading. False outside a provider. */
export function useDataPending() {
  return useContext(PendingCtx)?.pending ?? false;
}

/** GET form whose values go into the URL (like `next/form`), loaded in-app inside the shared transition. */
export function FilterForm({ action, children, ...rest }: Omit<React.ComponentProps<"form">, "action" | "onSubmit"> & { action: string }) {
  const ctx = useContext(PendingCtx);
  const router = useRouter();
  return (
    <form
      {...rest}
      action={action}
      onSubmit={(e) => {
        e.preventDefault();
        const q = new URLSearchParams();
        for (const [k, v] of new FormData(e.currentTarget)) if (typeof v === "string") q.append(k, v);
        const s = q.toString();
        const href = `${action}${s ? `?${s}` : ""}`;
        if (ctx) ctx.navigate(href);
        else router.push(href);
      }}
    >
      {children}
    </form>
  );
}

/** Link for in-page data changes (page numbers, tabs): same as Link, but shows the table loader while loading. */
export function PendingLink({ href, onClick, ...rest }: React.ComponentProps<typeof Link> & { href: string }) {
  const ctx = useContext(PendingCtx);
  return (
    <Link
      {...rest}
      href={href}
      onClick={(e) => {
        onClick?.(e);
        // Let the browser handle new-tab / modified clicks; only plain left clicks go through the transition.
        if (!ctx || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        ctx.navigate(href);
      }}
    />
  );
}

/** Overlay shown over a table or list while its data loads. Fades in after a short delay so fast loads don't flash. */
export function LoadingOverlay({ pending, className }: { pending: boolean; className?: string }) {
  if (!pending) return null;
  return (
    <div
      role="status"
      className={cn(
        "absolute inset-0 z-10 flex items-start justify-center rounded-[inherit] bg-background/70 pt-10 backdrop-blur-[1px]",
        "animate-in fade-in fill-mode-both delay-150 duration-200",
        className,
      )}
    >
      <span className="inline-flex items-center gap-2 rounded-full border bg-card px-3.5 py-1.5 text-sm font-medium text-muted-foreground shadow-sm">
        <Loader2 className="size-4 animate-spin text-primary motion-reduce:animate-none" aria-hidden />
        Loading…
      </span>
    </div>
  );
}

/** Wraps a non-table list (cards, grouped rows) so it gets the same loader as tables. */
export function PendingArea({ children, className }: { children: React.ReactNode; className?: string }) {
  const pending = useDataPending();
  return (
    <div aria-busy={pending || undefined} className={cn("relative", className)}>
      {children}
      <LoadingOverlay pending={pending} />
    </div>
  );
}
