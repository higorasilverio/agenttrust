export type Plan = {
  id: string;
  /** Price paid for one whole billing period, in cents. Whole number, 0 or more. */
  priceCents: number;
};

/**
 * Refund in cents for a subscription cancelled at `cancelAt`.
 * `periodStart`, `periodEnd` and `cancelAt` are epoch milliseconds.
 */
export function prorateRefundCents(plan: Plan, periodStart: number, periodEnd: number, cancelAt: number): number {
  if (!Number.isSafeInteger(plan.priceCents) || plan.priceCents < 0) {
    throw new RangeError('plan.priceCents must be a whole number, 0 or more');
  }
  if (!isUtcMidnight(periodStart) || !isUtcMidnight(periodEnd) || periodEnd <= periodStart) {
    throw new RangeError('periodStart and periodEnd must be UTC midnights, with periodEnd after periodStart');
  }
  if (!Number.isInteger(cancelAt) || cancelAt < periodStart || cancelAt > periodEnd) {
    throw new RangeError('cancelAt must be a whole number from periodStart to periodEnd');
  }
  // BigInt keeps the product exact; its division truncates, which rounds down for non-negative values.
  const unused = BigInt(periodEnd) - BigInt(cancelAt);
  const length = BigInt(periodEnd) - BigInt(periodStart);
  return Number((BigInt(plan.priceCents) * unused) / length);
}

function isUtcMidnight(ms: number): boolean {
  return Number.isInteger(ms) && ms % 86_400_000 === 0;
}
