// Pure installment maths, shared by the server (to create schedules) and the browser (live preview on the Fees page).
// Works in whole pence so the parts always add up exactly to the total.

export type PlanPart = { sequence: number; dueDate: Date; pence: number };

/** Split `totalPence` into `n` parts spread evenly across 12 months from `start`. Any leftover penny goes on the last part. */
export function planInstallments(totalPence: number, n: number, start: Date): PlanPart[] {
  if (!Number.isInteger(totalPence) || totalPence <= 0 || !Number.isInteger(n) || n < 1) return [];
  const base = Math.floor(totalPence / n);
  return Array.from({ length: n }, (_, i) => {
    const due = new Date(start);
    due.setUTCMonth(due.getUTCMonth() + Math.floor((12 * i) / n));
    const pence = i === n - 1 ? totalPence - base * (n - 1) : base;
    return { sequence: i + 1, dueDate: due, pence };
  }).filter((x) => x.pence > 0);
}

/** "9250", "9,250.5" or "£9250.50" → 925050 pence; anything else → null. Same cleaning as the server (D-056). */
export function toPence(amount: string): number | null {
  const m = /^(\d{1,8})(?:\.(\d{1,2}))?$/.exec(amount.replace(/[,\s£]/g, ""));
  if (!m) return null;
  return Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0"));
}
