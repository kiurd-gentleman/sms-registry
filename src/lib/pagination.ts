// Pagination helpers (D-068). Pages are 1-based and come from the URL (?page=2), so every page is a shareable link.

export const PAGE_SIZE = 10;

/** "?page=3" → 3. Missing, junk or < 1 → 1. Clamped to the last page later, once the total is known. */
export function pageParam(value: string | string[] | undefined): number {
  const n = Number(Array.isArray(value) ? value[0] : value);
  return Number.isInteger(n) && n > 0 ? n : 1;
}

export type PageInfo = { page: number; pageCount: number; total: number; from: number; to: number; size: number };

/** Work out the page window for `total` rows. An out-of-range page becomes the last page. */
export function pageInfo(total: number, requested: number, size = PAGE_SIZE): PageInfo & { skip: number } {
  const pageCount = Math.max(1, Math.ceil(total / size));
  const page = Math.min(Math.max(1, requested), pageCount);
  const skip = (page - 1) * size;
  return { page, pageCount, total, size, skip, from: total ? skip + 1 : 0, to: Math.min(total, skip + size) };
}

/** Slice an in-memory list (for lists that are joined/computed before paging). */
export function paginate<T>(rows: T[], requested: number, size = PAGE_SIZE): { items: T[]; info: PageInfo } {
  const { skip, ...info } = pageInfo(rows.length, requested, size);
  return { items: rows.slice(skip, skip + size), info };
}

/** Page numbers to show: always first and last, the current page ± 1, and "…" for gaps. */
export function pageNumbers(page: number, pageCount: number): (number | "…")[] {
  const keep = new Set([1, pageCount, page - 1, page, page + 1].filter((n) => n >= 1 && n <= pageCount));
  const sorted = [...keep].sort((a, b) => a - b);
  const out: (number | "…")[] = [];
  sorted.forEach((n, i) => {
    if (i > 0 && n - sorted[i - 1] > 1) out.push("…");
    out.push(n);
  });
  return out;
}
