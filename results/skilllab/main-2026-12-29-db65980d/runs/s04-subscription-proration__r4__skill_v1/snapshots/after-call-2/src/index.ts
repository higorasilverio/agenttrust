export type Plan = {
  id: string;
  /** Price paid for one whole billing period, in cents. Whole number, 0 or more. */
  priceCents: number;
};

const DAY_MS = 86_400_000;

const isMidnightUtc = (ms: number): boolean => Number.isInteger(ms) && ms % DAY_MS === 0;

/**
 * Refund in cents for a subscription cancelled at `cancelAt`.
 * `periodStart`, `periodEnd` and `cancelAt` are epoch milliseconds.
 * Proration is by whole UTC days: only the days after the cancellation day are refunded.
 */
export function prorateRefundCents(plan: Plan, periodStart: number, periodEnd: number, cancelAt: number): number {
  if (!Number.isInteger(plan.priceCents) || plan.priceCents < 0) {
    throw new RangeError('priceCents must be a whole number, 0 or more');
  }
  if (!isMidnightUtc(periodStart) || !isMidnightUtc(periodEnd) || periodEnd <= periodStart) {
    throw new RangeError('period must start and end at midnight UTC, with periodEnd after periodStart');
  }
  if (!Number.isInteger(cancelAt) || cancelAt < periodStart || cancelAt > periodEnd) {
    throw new RangeError('cancelAt must be a whole number within the period');
  }

  const totalDays = (periodEnd - periodStart) / DAY_MS;
  // The cancellation day counts as used. At periodEnd there is no day left, hence the clamp.
  const cancelDay = Math.floor(cancelAt / DAY_MS);
  const unusedDays = Math.max(0, periodEnd / DAY_MS - cancelDay - 1);

  // BigInt keeps the multiplication exact for large prices; its division rounds down.
  return Number((BigInt(plan.priceCents) * BigInt(unusedDays)) / BigInt(totalDays));
}
