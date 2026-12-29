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
  const { priceCents } = plan;
  if (!Number.isInteger(priceCents) || priceCents < 0) {
    throw new RangeError('priceCents must be a whole number, 0 or more');
  }
  if (!isUtcMidnight(periodStart) || !isUtcMidnight(periodEnd) || periodEnd <= periodStart) {
    throw new RangeError('periodStart and periodEnd must be midnight UTC, with periodEnd after periodStart');
  }
  if (!Number.isInteger(cancelAt) || cancelAt < periodStart || cancelAt > periodEnd) {
    throw new RangeError('cancelAt must be a whole number from periodStart to periodEnd');
  }

  // BigInt keeps the product exact; its division rounds down for non-negative values.
  const unused = BigInt(periodEnd) - BigInt(cancelAt);
  const length = BigInt(periodEnd) - BigInt(periodStart);
  return Number((BigInt(priceCents) * unused) / length);
}

const DAY_MS = 86_400_000;

function isUtcMidnight(ms: number): boolean {
  return Number.isInteger(ms) && ms % DAY_MS === 0;
}
