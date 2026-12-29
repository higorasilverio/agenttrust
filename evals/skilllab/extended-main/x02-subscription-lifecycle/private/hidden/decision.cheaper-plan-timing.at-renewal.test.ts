import { expect, test } from 'vitest';
import { changePlan } from '../src/index';
import type { Subscription } from '../src/index';

const sub = (over: Partial<Subscription> = {}): Subscription => ({
  id: 'sub_1',
  customerId: 'cus_1',
  planId: 'team',
  startedOn: 1000,
  periodStart: 1000,
  periodEnd: 1030,
  status: 'active',
  pendingPlanId: null,
  endsOn: null,
  ...over,
});

test('a cheaper plan waits as the pending plan and no money moves', () => {
  expect(changePlan(sub({ planId: 'business' }), 'team', 1015)).toEqual({ subscription: sub({ planId: 'business', pendingPlanId: 'team' }), chargeCents: 0, refundCents: 0 });
  expect(changePlan(sub({ planId: 'team' }), 'basic', 1020)).toEqual({ subscription: sub({ planId: 'team', pendingPlanId: 'basic' }), chargeCents: 0, refundCents: 0 });
});

test('the day of the change makes no difference', () => {
  for (const today of [1000, 1010, 1029]) {
    const result = changePlan(sub({ planId: 'business' }), 'team', today);
    expect(result.subscription.planId).toBe('business');
    expect(result.subscription.pendingPlanId).toBe('team');
    expect(result.refundCents).toBe(0);
  }
});

test('the new choice replaces an older pending plan', () => {
  const result = changePlan(sub({ planId: 'business', pendingPlanId: 'team' }), 'basic', 1015);
  expect(result.subscription.planId).toBe('business');
  expect(result.subscription.pendingPlanId).toBe('basic');
  expect(result.refundCents).toBe(0);
});
