export type Plan = { id: string; priceCents: number };

const DAY_MS = 86_400_000;

function check(plan: Plan, periodStart: number, periodEnd: number, cancelAt: number): void {
  if (!Number.isInteger(plan.priceCents) || plan.priceCents < 0) throw new RangeError('priceCents must be a whole number, 0 or more');
  for (const edge of [periodStart, periodEnd]) {
    if (!Number.isInteger(edge) || edge % DAY_MS !== 0) throw new RangeError('a period starts and ends at midnight UTC');
  }
  if (periodEnd <= periodStart) throw new RangeError('periodEnd must be after periodStart');
  if (!Number.isInteger(cancelAt) || cancelAt < periodStart || cancelAt > periodEnd) throw new RangeError('cancelAt must be a whole number inside the period');
}

/** floor(price * part / whole) without float error. */
const share = (priceCents: number, part: number, whole: number): number => Number((BigInt(priceCents) * BigInt(part)) / BigInt(whole));

export function prorateRefundCents(plan: Plan, periodStart: number, periodEnd: number, cancelAt: number): number {
  check(plan, periodStart, periodEnd, cancelAt);
  const totalDays = (periodEnd - periodStart) / DAY_MS;
  // The day of the cancellation counts as used, whatever the time of day.
  const usedDays = Math.min(totalDays, Math.floor((cancelAt - periodStart) / DAY_MS) + 1);
  return share(plan.priceCents, totalDays - usedDays, totalDays);
}
