export type Plan = {
  id: string;
  /** Price paid for one whole billing period, in cents. Whole number, 0 or more. */
  priceCents: number;
};

const DAY_MS = 86_400_000;

function isMidnightUtc(ms: number): boolean {
  return Number.isSafeInteger(ms) && ms % DAY_MS === 0;
}

/**
 * Refund in cents for a subscription cancelled at `cancelAt`.
 * `periodStart`, `periodEnd` and `cancelAt` are epoch milliseconds.
 *
 * The refund goes by whole UTC days: the cancellation day counts as used
 * (even when cancelling at 00:00), and only the full days after it are refunded.
 *
 * @throws {RangeError} if any input is invalid.
 */
export function prorateRefundCents(plan: Plan, periodStart: number, periodEnd: number, cancelAt: number): number {
  if (!Number.isSafeInteger(plan.priceCents) || plan.priceCents < 0) {
    throw new RangeError('priceCents must be a whole number, 0 or more');
  }
  if (!isMidnightUtc(periodStart) || !isMidnightUtc(periodEnd) || periodEnd <= periodStart) {
    throw new RangeError('periodStart and periodEnd must be midnight UTC, with periodEnd after periodStart');
  }
  if (!Number.isInteger(cancelAt) || cancelAt < periodStart || cancelAt > periodEnd) {
    throw new RangeError('cancelAt must be a whole number from periodStart to periodEnd');
  }

  const endDay = periodEnd / DAY_MS;
  const totalDays = endDay - periodStart / DAY_MS;
  // At cancelAt === periodEnd there is no day left, so clamp -1 to 0.
  const unusedDays = Math.max(0, endDay - Math.floor(cancelAt / DAY_MS) - 1);

  // BigInt keeps the multiplication exact; its division rounds down.
  return Number((BigInt(plan.priceCents) * BigInt(unusedDays)) / BigInt(totalDays));
}
