import { INTENT } from './_intent';
import { planFor } from './plans';
import { COOLING_OFF_DAYS } from './policy';
import type { Change, Subscription } from './types';

/** The customer cancels the subscription on day `today`. */
export function cancel(sub: Subscription, today: number): Change {
  if (sub.status !== 'active') throw new RangeError('the subscription is not active');
  if (!Number.isInteger(today) || today < sub.periodStart || today >= sub.periodEnd) throw new RangeError('today is not in the current period');

  const opensOn = INTENT['cooling-off-start'] === 'since-signup' ? sub.startedOn : sub.periodStart;
  const daysIn = today - opensOn;
  if (daysIn >= 0 && daysIn < COOLING_OFF_DAYS) {
    return { subscription: { ...sub, status: 'ended', endsOn: today, pendingPlanId: null }, chargeCents: 0, refundCents: planFor(sub.planId).priceCents };
  }
  return { subscription: { ...sub, status: 'ending', endsOn: sub.periodEnd, pendingPlanId: null }, chargeCents: 0, refundCents: 0 };
}
