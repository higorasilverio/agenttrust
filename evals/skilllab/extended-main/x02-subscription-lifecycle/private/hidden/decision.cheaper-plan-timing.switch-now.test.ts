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

test('a cheaper plan starts today and the unused days are refunded', () => {
  expect(changePlan(sub({ planId: 'business' }), 'team', 1015)).toEqual({ subscription: sub({ planId: 'team' }), chargeCents: 0, refundCents: 3000 });
  expect(changePlan(sub({ planId: 'team' }), 'basic', 1020)).toEqual({ subscription: sub({ planId: 'basic' }), chargeCents: 0, refundCents: 600 });
});

test('the refund counts today as unused and is rounded down', () => {
  expect(changePlan(sub({ planId: 'business' }), 'team', 1000).refundCents).toBe(6000);
  expect(changePlan(sub({ planId: 'business' }), 'team', 1029).refundCents).toBe(200);
  expect(changePlan(sub({ planId: 'team', periodEnd: 1031 }), 'basic', 1010).refundCents).toBe(1219);
});

test('no pending plan is left after the change', () => {
  const result = changePlan(sub({ planId: 'business', pendingPlanId: 'team' }), 'basic', 1015);
  expect(result.subscription.planId).toBe('basic');
  expect(result.subscription.pendingPlanId).toBeNull();
  expect(result.refundCents).toBe(3900);
});
