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
  throw new Error('not implemented');
}
