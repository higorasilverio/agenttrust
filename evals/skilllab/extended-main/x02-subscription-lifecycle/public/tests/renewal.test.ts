import { expect, test } from 'vitest';
import { dayNumber, planFor, renew } from '../src/index';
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

test('planFor knows the plans and throws for an unknown id', () => {
  expect(planFor('team').priceCents).toBe(3000);
  expect(() => planFor('gold')).toThrow(RangeError);
});

test('dayNumber counts days since 1970-01-01', () => {
  expect(dayNumber('1970-01-01')).toBe(0);
  expect(dayNumber('1970-02-01')).toBe(31);
  expect(dayNumber('2031-03-10') - dayNumber('2031-03-01')).toBe(9);
});

test('renew charges the plan and moves the period forward', () => {
  expect(renew(sub())).toEqual({ subscription: sub({ periodStart: 1030, periodEnd: 1060 }), chargeCents: 3000, refundCents: 0 });
});

test('renew applies a plan that support has set', () => {
  const result = renew(sub({ pendingPlanId: 'business' }));
  expect(result.subscription.planId).toBe('business');
  expect(result.subscription.pendingPlanId).toBeNull();
  expect(result.chargeCents).toBe(9000);
});

test('renew ends a subscription that was cancelled', () => {
  const result = renew(sub({ status: 'ending', endsOn: 1030 }));
  expect(result.subscription.status).toBe('ended');
  expect(result.chargeCents).toBe(0);
});
