// Institution settings. One currency and one timezone per deployment (README: Decisions).
export const appConfig = {
  currency: process.env.APP_CURRENCY ?? "GBP",
  timezone: process.env.APP_TIMEZONE ?? "Europe/London",
  locale: process.env.APP_LOCALE ?? "en-GB",
  uploadDir: process.env.UPLOAD_DIR ?? "./uploads",
  maxUploadBytes: 10 * 1024 * 1024,
};

/** Today's calendar date (YYYY-MM-DD) in the institution's timezone, not the server's. */
export function todayISO(now = new Date()): string {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", { timeZone: appConfig.timezone }).format(now);
}

/** A DATE column value for "today", as Prisma expects (UTC midnight). */
export function todayDate(now = new Date()): Date {
  return new Date(`${todayISO(now)}T00:00:00Z`);
}
