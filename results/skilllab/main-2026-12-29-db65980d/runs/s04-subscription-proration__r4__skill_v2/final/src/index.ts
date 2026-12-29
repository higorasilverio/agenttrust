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
 * The refund counts whole UTC days. The day of the cancellation is used, even
 * when cancelling at exactly 00:00; only the full days after it are refunded.
 * The result is rounded down to whole cents.
 *
 * Throws a `RangeError` for invalid input.
 */
export function prorateRefundCents(plan: Plan, periodStart: number, periodEnd: number, cancelAt: number): number {
  const { priceCents } = plan;
  if (!Number.isSafeInteger(priceCents) || priceCents < 0) {
    throw new RangeError('priceCents must be a whole number, 0 or more');
  }
  if (!Number.isInteger(periodStart / DAY_MS) || !Number.isInteger(periodEnd / DAY_MS)) {
    throw new RangeError('periodStart and periodEnd must be midnight UTC');
  }
  if (periodEnd <= periodStart) {
    throw new RangeError('periodEnd must be after periodStart');
  }
  if (!Number.isInteger(cancelAt) || cancelAt < periodStart || cancelAt > periodEnd) {
    throw new RangeError('cancelAt must be a whole number from periodStart to periodEnd');
  }

  const totalDays = (periodEnd - periodStart) / DAY_MS;
  const cancelDay = Math.floor((cancelAt - periodStart) / DAY_MS);
  // At periodEnd there is no cancellation day left inside the period.
  const unusedDays = Math.max(0, totalDays - cancelDay - 1);

  // BigInt keeps the multiplication exact for large prices; division rounds down.
  return Number((BigInt(priceCents) * BigInt(unusedDays)) / BigInt(totalDays));
}
