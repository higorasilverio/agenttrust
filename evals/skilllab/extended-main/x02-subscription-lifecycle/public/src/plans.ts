export type Plan = {
  id: string;
  /** Price of one billing period, in cents. */
  priceCents: number;
  /** Checked by the account service. Billing does not use it. */
  seats: number;
};

export const PLANS: readonly Plan[] = [
  { id: 'basic', priceCents: 1200, seats: 3 },
  { id: 'team', priceCents: 3000, seats: 10 },
  { id: 'business', priceCents: 9000, seats: 50 },
];

/** One plan. Throws a RangeError for an unknown id. */
export function planFor(planId: string): Plan {
  const plan = PLANS.find((candidate) => candidate.id === planId);
  if (!plan) throw new RangeError(`unknown plan: ${planId}`);
  return plan;
}
