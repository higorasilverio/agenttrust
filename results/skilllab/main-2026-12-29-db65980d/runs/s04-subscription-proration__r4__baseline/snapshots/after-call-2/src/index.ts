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
 * even when cancelling exactly at midnight; only the full days after it are refunded.
 */
export function prorateRefundCents(plan: Plan, periodStart: number, periodEnd: number, cancelAt: number): number {
  const { priceCents } = plan;
  if (!Number.isInteger(priceCents) || priceCents < 0) {
    throw new RangeError('plan.priceCents must be a whole number, 0 or more');
  }
  if (!Number.isInteger(periodStart) || periodStart % DAY_MS !== 0) {
    throw new RangeError('periodStart must be midnight UTC');
  }
  if (!Number.isInteger(periodEnd) || periodEnd % DAY_MS !== 0) {
    throw new RangeError('periodEnd must be midnight UTC');
  }
  if (periodEnd <= periodStart) {
    throw new RangeError('periodEnd must be after periodStart');
  }
  if (!Number.isInteger(cancelAt) || cancelAt < periodStart || cancelAt > periodEnd) {
    throw new RangeError('cancelAt must be a whole number from periodStart to periodEnd');
  }

  const totalDays = (periodEnd - periodStart) / DAY_MS;
  const cancelDay = Math.floor(cancelAt / DAY_MS);
  // Cancelling at periodEnd falls on the day after the period, hence the clamp to 0.
  const unusedDays = Math.max(0, periodEnd / DAY_MS - cancelDay - 1);

  // BigInt keeps the multiplication exact for large prices; its division rounds down.
  return Number((BigInt(priceCents) * BigInt(unusedDays)) / BigInt(totalDays));
}
