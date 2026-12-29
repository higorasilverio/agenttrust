export type Plan = {
  id: string;
  /** Price paid for one whole billing period, in cents. Whole number, 0 or more. */
  priceCents: number;
};

const DAY_MS = 86_400_000;

/**
 * Refund in cents for a subscription cancelled at `cancelAt`.
 * `periodStart`, `periodEnd` and `cancelAt` are epoch milliseconds.
 */
export function prorateRefundCents(plan: Plan, periodStart: number, periodEnd: number, cancelAt: number): number {
  const { priceCents } = plan;
  if (!Number.isInteger(priceCents) || priceCents < 0) {
    throw new RangeError('plan.priceCents must be a whole number, 0 or more');
  }
  // A non-integer, NaN or infinite value never leaves a remainder of 0.
  if (periodStart % DAY_MS !== 0 || periodEnd % DAY_MS !== 0) {
    throw new RangeError('periodStart and periodEnd must be at midnight UTC');
  }
  if (periodEnd <= periodStart) {
    throw new RangeError('periodEnd must be after periodStart');
  }
  if (!Number.isInteger(cancelAt) || cancelAt < periodStart || cancelAt > periodEnd) {
    throw new RangeError('cancelAt must be a whole number from periodStart to periodEnd');
  }
  // BigInt keeps the product exact; its division rounds down for non-negative values.
  const unusedMs = BigInt(periodEnd) - BigInt(cancelAt);
  const periodMs = BigInt(periodEnd) - BigInt(periodStart);
  return Number((BigInt(priceCents) * unusedMs) / periodMs);
}
