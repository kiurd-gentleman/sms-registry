import { PendingLink } from "@/components/pending-nav";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { pageNumbers, type PageInfo } from "@/lib/pagination";

type Params = Record<string, string | string[] | undefined>;

/**
 * "Showing 21–40 of 87" + Previous / page numbers / Next (D-068). Links load in-app with the table loader (D-153); the other URL params
 * (search, filters, ?year=) are kept, and `param` lets one page hold two lists (e.g. ?history=2).
 * Always shown, even for a single page (D-074); hidden only when the list is empty (the page shows its own empty state).
 */
export function Pagination({ info, path, params = {}, param = "page", hash, noun = "rows" }: {
  info: PageInfo;
  path: string;
  params?: Params;
  param?: string;
  hash?: string;
  noun?: string;
}) {
  if (info.total === 0) return null;
  const href = (p: number) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (k === param || v == null || v === "") continue;
      (Array.isArray(v) ? v : [v]).forEach((x) => q.append(k, x));
    }
    if (p > 1) q.set(param, String(p));
    const s = q.toString();
    return `${path}${s ? `?${s}` : ""}${hash ? `#${hash}` : ""}`;
  };
  const btn = "inline-flex h-8 min-w-8 items-center justify-center gap-1 rounded-md border px-2 text-sm font-medium transition-colors";
  const off = "pointer-events-none opacity-40";

  return (
    <nav aria-label="Pagination" className="flex flex-col items-center justify-between gap-3 pt-4 sm:flex-row">
      <p className="text-sm text-muted-foreground">
        Showing <span className="font-medium text-foreground tabular-nums">{info.from}–{info.to}</span> of <span className="font-medium text-foreground tabular-nums">{info.total}</span> {noun}
      </p>
      <ul className="flex flex-wrap items-center gap-1">
        <li>
          <PendingLink href={href(info.page - 1)} aria-disabled={info.page === 1} tabIndex={info.page === 1 ? -1 : undefined} className={cn(btn, "bg-card hover:bg-muted", info.page === 1 && off)}>
            <ChevronLeft className="size-4" /><span className="hidden sm:inline">Previous</span>
          </PendingLink>
        </li>
        {pageNumbers(info.page, info.pageCount).map((n, i) =>
          n === "…" ? (
            <li key={`gap-${i}`} className="px-1 text-sm text-muted-foreground">…</li>
          ) : (
            <li key={n}>
              <PendingLink
                href={href(n)}
                aria-current={n === info.page ? "page" : undefined}
                className={cn(btn, "tabular-nums", n === info.page ? "pointer-events-none border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-muted")}
              >
                {n}
              </PendingLink>
            </li>
          ),
        )}
        <li>
          <PendingLink href={href(info.page + 1)} aria-disabled={info.page === info.pageCount} tabIndex={info.page === info.pageCount ? -1 : undefined} className={cn(btn, "bg-card hover:bg-muted", info.page === info.pageCount && off)}>
            <span className="hidden sm:inline">Next</span><ChevronRight className="size-4" />
          </PendingLink>
        </li>
      </ul>
    </nav>
  );
}
