import { FilterForm } from "@/components/pending-nav";
import Link from "next/link";
import { SearchIcon } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";

/**
 * GET search form via FilterForm (D-071, D-152, D-153): stays in the app (no full reload); the query lives in the URL (?q=), so results survive a refresh and can be shared.
 * Submitting resets to page 1 (no ?page= in the form). `keep` carries other params (e.g. ?year=); `children` adds filters.
 */
export function SearchBar({ path, q, placeholder, keep = {}, active, children }: {
  path: string;
  q?: string;
  placeholder: string;
  keep?: Record<string, string | undefined>;
  active?: boolean;
  children?: React.ReactNode;
}) {
  const filtered = active ?? Boolean(q);
  return (
    <FilterForm action={path} className="flex flex-wrap gap-2" role="search">
      {Object.entries(keep).map(([k, v]) => v && <input key={k} type="hidden" name={k} value={v} />)}
      <div className="relative min-w-0 flex-1 basis-56">
        <SearchIcon aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <input type="search" name="q" defaultValue={q} placeholder={placeholder} aria-label="Search" className="h-8 w-full rounded-lg border border-input bg-background pr-2.5 pl-8 text-sm" />
      </div>
      {children}
      <button className={buttonVariants({ variant: "secondary" })}>Search</button>
      {filtered && <Link href={keep.year ? `${path}?year=${keep.year}` : path} className={buttonVariants({ variant: "ghost" })}>Clear</Link>}
    </FilterForm>
  );
}
