export type Plan = {
  id: string;
  /** Price paid for one whole billing period, in cents. Whole number, 0 or more. */
  priceCents: number;
};

const DAY_MS = 86_400_000;

/**
 * Refund in cents for a subscription cancelled at `cancelAt`.
 * `periodStart`, `periodEnd` and `cancelAt` are epoch milliseconds.
 *
 * The refund goes by whole UTC days. The day of the cancellation counts as used,
 * even when cancelling at 00:00; only the full days after it are refunded.
 */
export function prorateRefundCents(plan: Plan, periodStart: number, periodEnd: number, cancelAt: number): number {
  const { priceCents } = plan;
  if (!Number.isInteger(priceCents) || priceCents < 0) {
    throw new RangeError('priceCents must be a whole number, 0 or more');
  }
  if (!isMidnightUtc(periodStart) || !isMidnightUtc(periodEnd) || periodEnd <= periodStart) {
    throw new RangeError('the period must start and end at midnight UTC, with the end after the start');
  }
  if (!Number.isInteger(cancelAt) || cancelAt < periodStart || cancelAt > periodEnd) {
    throw new RangeError('cancelAt must be a whole number within the period');
  }

  const totalDays = (periodEnd - periodStart) / DAY_MS;
  const cancelDay = Math.floor((cancelAt - periodStart) / DAY_MS);
  // Cancelling at periodEnd falls on the day after the period, hence the clamp.
  const unusedDays = Math.max(0, totalDays - cancelDay - 1);

  // BigInt keeps the product exact for large prices; its division rounds down.
  return Number((BigInt(priceCents) * BigInt(unusedDays)) / BigInt(totalDays));
}

function isMidnightUtc(ms: number): boolean {
  return Number.isInteger(ms) && ms % DAY_MS === 0;
}
