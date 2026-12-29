import { INTENT } from './_intent';
import { periodDays } from './days';
import { planFor } from './plans';
import type { Change, Subscription } from './types';

/** The customer moves the subscription to another plan on day `today`. */
export function changePlan(sub: Subscription, newPlanId: string, today: number): Change {
  if (sub.status !== 'active') throw new RangeError('the subscription is not active');
  if (!Number.isInteger(today) || today < sub.periodStart || today >= sub.periodEnd) throw new RangeError('today is not in the current period');
  const current = planFor(sub.planId);
  const next = planFor(newPlanId);
  if (next.id === current.id) throw new RangeError('the subscription is on this plan already');

  const unusedDays = sub.periodEnd - today;
  const prorated = (cents: number): number => Math.floor((cents * unusedDays) / periodDays(sub));

  if (next.priceCents > current.priceCents) {
    return { subscription: { ...sub, planId: next.id, pendingPlanId: null }, chargeCents: prorated(next.priceCents - current.priceCents), refundCents: 0 };
  }
  if (INTENT['cheaper-plan-timing'] === 'switch-now') {
    return { subscription: { ...sub, planId: next.id, pendingPlanId: null }, chargeCents: 0, refundCents: prorated(current.priceCents - next.priceCents) };
  }
  return { subscription: { ...sub, pendingPlanId: next.id }, chargeCents: 0, refundCents: 0 };
}
