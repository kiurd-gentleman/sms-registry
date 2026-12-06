import { z } from "zod";

/** True only for a real calendar date "YYYY-MM-DD": rejects 2000-02-31, 2025-13-45, 2023-02-29 (D-078). */
export function isRealDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  // JavaScript rolls impossible dates over (31 Feb → 2/3 Mar) or gives NaN; a real date survives the round trip.
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

/** A date field "YYYY-MM-DD" that must exist on the calendar. Later refinements only run on real dates. */
export const isoDate = z.string().trim().refine(isRealDate, { message: "Enter a real date.", abort: true });
