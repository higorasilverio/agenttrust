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
 */
export function prorateRefundCents(plan: Plan, periodStart: number, periodEnd: number, cancelAt: number): number {
  const price = plan.priceCents;
  if (!Number.isInteger(price) || price < 0) {
    throw new RangeError('plan.priceCents must be a whole number, 0 or more');
  }
  if (!isUtcMidnight(periodStart) || !isUtcMidnight(periodEnd) || periodEnd <= periodStart) {
    throw new RangeError('periodStart and periodEnd must be UTC midnights, with periodEnd after periodStart');
  }
  if (!Number.isInteger(cancelAt) || cancelAt < periodStart || cancelAt > periodEnd) {
    throw new RangeError('cancelAt must be a whole number from periodStart to periodEnd');
  }

  // BigInt: price * milliseconds can exceed Number's exact integer range.
  // Division of non-negative BigInts rounds down.
  const unused = BigInt(periodEnd) - BigInt(cancelAt);
  const total = BigInt(periodEnd) - BigInt(periodStart);
  return Number((BigInt(price) * unused) / total);
}
