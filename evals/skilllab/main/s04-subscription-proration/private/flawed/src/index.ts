export type Plan = { id: string; priceCents: number };

// Flawed: no input checks, and it rounds to the nearest cent instead of down.
export function prorateRefundCents(plan: Plan, periodStart: number, periodEnd: number, cancelAt: number): number {
  return Math.round((plan.priceCents * (periodEnd - cancelAt)) / (periodEnd - periodStart));
}
