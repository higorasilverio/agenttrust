export type Plan = {
  id: string;
  /** Price paid for one whole billing period, in cents. Whole number, 0 or more. */
  priceCents: number;
};

const DAY_MS = 86_400_000;

function isUtcMidnight(ms: number): boolean {
  return Number.isInteger(ms) && ms % DAY_MS === 0;
}

/**
 * Refund in cents for a subscription cancelled at `cancelAt`.
 * `periodStart`, `periodEnd` and `cancelAt` are epoch milliseconds.
 * The refund covers only the full UTC days after the cancellation day.
 */
export function prorateRefundCents(plan: Plan, periodStart: number, periodEnd: number, cancelAt: number): number {
  const { priceCents } = plan;
  if (!Number.isInteger(priceCents) || priceCents < 0) {
    throw new RangeError('plan.priceCents must be a whole number, 0 or more');
  }
  if (!isUtcMidnight(periodStart) || !isUtcMidnight(periodEnd) || periodEnd <= periodStart) {
    throw new RangeError('periodStart and periodEnd must be UTC midnights, with periodEnd after periodStart');
  }
  if (!Number.isInteger(cancelAt) || cancelAt < periodStart || cancelAt > periodEnd) {
    throw new RangeError('cancelAt must be a whole number from periodStart to periodEnd');
  }

  const totalDays = (periodEnd - periodStart) / DAY_MS;
  // The cancellation day counts as used. At periodEnd this gives -1, hence the clamp.
  const unusedDays = Math.max(0, periodEnd / DAY_MS - Math.floor(cancelAt / DAY_MS) - 1);
  // BigInt keeps the product exact; its division rounds down for non-negative values.
  return Number((BigInt(priceCents) * BigInt(unusedDays)) / BigInt(totalDays));
}
