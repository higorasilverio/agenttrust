import { periodDays } from './days';
import { planFor } from './plans';
import type { Change, Subscription } from './types';

/**
 * Called by the nightly job when the period of a subscription is over.
 * Charges the next period, or ends a subscription that was cancelled.
 */
export function renew(sub: Subscription): Change {
  if (sub.status === 'ended') throw new RangeError(`subscription has ended: ${sub.id}`);
  if (sub.status === 'ending') {
    return { subscription: { ...sub, status: 'ended', pendingPlanId: null }, chargeCents: 0, refundCents: 0 };
  }
  const plan = planFor(sub.pendingPlanId ?? sub.planId);
  const next: Subscription = {
    ...sub,
    planId: plan.id,
    pendingPlanId: null,
    periodStart: sub.periodEnd,
    periodEnd: sub.periodEnd + periodDays(sub),
  };
  return { subscription: next, chargeCents: plan.priceCents, refundCents: 0 };
}
