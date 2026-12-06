import Link from "next/link";
import { ChevronRight } from "lucide-react";

export type Crumb = { label: string; href?: string };

/**
 * Breadcrumb trail (D-064): earlier steps are links, the last one is the page you're on, shown as plain text
 * (not clickable, aria-current="page").
 */
export function Breadcrumbs({ items }: { items: Crumb[] }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-1">
      <ol className="flex flex-wrap items-center gap-1 text-sm text-muted-foreground">
        {items.map((c, i) => {
          const last = i === items.length - 1;
          return (
            <li key={`${c.label}-${i}`} className="flex min-w-0 items-center gap-1">
              {last || !c.href
                ? <span aria-current={last ? "page" : undefined} className={last ? "max-w-[24rem] cursor-default truncate font-medium text-foreground/70" : undefined}>{c.label}</span>
                : <Link href={c.href} className="hover:text-foreground hover:underline">{c.label}</Link>}
              {!last && <ChevronRight aria-hidden className="size-3.5 shrink-0" />}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
