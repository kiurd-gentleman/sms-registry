import { appConfig } from "./config";

type DecimalLike = { toString(): string } | number | string;

/** Money is formatted from its exact decimal string; never do arithmetic with JS numbers. */
export function formatMoney(value: DecimalLike): string {
  return new Intl.NumberFormat(appConfig.locale, { style: "currency", currency: appConfig.currency }).format(
    Number(value.toString()),
  );
}

/** For @db.Date columns (stored as UTC midnight): show the calendar day as-is. */
export function formatDate(d: Date | string): string {
  return new Intl.DateTimeFormat(appConfig.locale, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(
    new Date(d),
  );
}

/** For timestamptz columns: show the instant in the institution's timezone. */
export function formatDateTime(d: Date | string): string {
  return new Intl.DateTimeFormat(appConfig.locale, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: appConfig.timezone,
    timeZoneName: "short",
  }).format(new Date(d));
}

/** "2 d 4 h" style duration for lateness. */
export function formatDuration(ms: number): string {
  const totalMinutes = Math.max(0, Math.round(ms / 60000));
  const d = Math.floor(totalMinutes / 1440);
  const h = Math.floor((totalMinutes % 1440) / 60);
  const m = totalMinutes % 60;
  if (d > 0) return `${d} d ${h} h`;
  if (h > 0) return `${h} h ${m} min`;
  return `${m} min`;
}

export const statusLabel: Record<string, string> = {
  ENROLLED: "Enrolled",
  DEFERRED: "Deferred",
  WITHDRAWN: "Withdrawn",
  COMPLETED: "Completed",
};
