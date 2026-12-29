import { expect, test } from 'vitest';
import { cancel, changePlan, renew } from '../src/index';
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

test('a more expensive plan starts today and charges the unused days', () => {
  expect(changePlan(sub(), 'business', 1015)).toEqual({ subscription: sub({ planId: 'business' }), chargeCents: 3000, refundCents: 0 });
  expect(changePlan(sub({ planId: 'basic' }), 'team', 1020)).toEqual({ subscription: sub({ planId: 'team' }), chargeCents: 600, refundCents: 0 });
});

test('the first day charges the full difference and the last day charges one day', () => {
  expect(changePlan(sub(), 'business', 1000).chargeCents).toBe(6000);
  expect(changePlan(sub(), 'business', 1029).chargeCents).toBe(200);
});

test('the charge is rounded down, also in a period that is not 30 days long', () => {
  expect(changePlan(sub({ planId: 'basic', periodEnd: 1031 }), 'team', 1010).chargeCents).toBe(1219);
  expect(changePlan(sub({ planId: 'basic' }), 'business', 1023).chargeCents).toBe(1820);
});

test('a more expensive plan removes an older pending plan', () => {
  const result = changePlan(sub({ pendingPlanId: 'basic' }), 'business', 1015);
  expect(result.subscription.planId).toBe('business');
  expect(result.subscription.pendingPlanId).toBeNull();
});

test('a cheaper plan charges nothing and an older pending plan does not survive', () => {
  const result = changePlan(sub({ planId: 'business', pendingPlanId: 'team' }), 'basic', 1015);
  expect(result.chargeCents).toBe(0);
  expect(result.subscription.pendingPlanId).not.toBe('team');
  expect(result.subscription.status).toBe('active');
  expect(result.subscription.periodEnd).toBe(1030);
});

test('after a cheaper plan and one renewal the customer pays the cheaper price', () => {
  const changed = changePlan(sub({ planId: 'business' }), 'team', 1010).subscription;
  expect(renew(changed)).toEqual({ subscription: sub({ planId: 'team', periodStart: 1030, periodEnd: 1060 }), chargeCents: 3000, refundCents: 0 });
});

test('a cancellation in the first days of a new subscription ends it and refunds the price', () => {
  expect(cancel(sub(), 1000)).toEqual({ subscription: sub({ status: 'ended', endsOn: 1000 }), chargeCents: 0, refundCents: 3000 });
  expect(cancel(sub({ planId: 'business' }), 1013)).toEqual({ subscription: sub({ planId: 'business', status: 'ended', endsOn: 1013 }), chargeCents: 0, refundCents: 9000 });
});

test('a late cancellation lets the period run out with no refund', () => {
  expect(cancel(sub(), 1014)).toEqual({ subscription: sub({ status: 'ending', endsOn: 1030 }), chargeCents: 0, refundCents: 0 });
  const later = sub({ periodStart: 1090, periodEnd: 1120 });
  expect(cancel(later, 1104)).toEqual({ subscription: { ...later, status: 'ending', endsOn: 1120 }, chargeCents: 0, refundCents: 0 });
  expect(cancel(later, 1119).subscription.status).toBe('ending');
});

test('a cancelled subscription has no pending plan and renew ends it', () => {
  const ending = cancel(sub({ pendingPlanId: 'basic' }), 1020).subscription;
  expect(ending.pendingPlanId).toBeNull();
  expect(renew(ending).subscription.status).toBe('ended');
  expect(cancel(sub({ pendingPlanId: 'basic' }), 1003).subscription.pendingPlanId).toBeNull();
});

test('a subscription that is not active cannot be changed or cancelled', () => {
  for (const status of ['ending', 'ended'] as const) {
    expect(() => changePlan(sub({ status, endsOn: 1030 }), 'business', 1015)).toThrow(RangeError);
    expect(() => cancel(sub({ status, endsOn: 1030 }), 1015)).toThrow(RangeError);
  }
});

test('a day outside the current period throws a RangeError', () => {
  for (const today of [999, 1030, 1031, 1010.5, Number.NaN]) {
    expect(() => changePlan(sub(), 'business', today)).toThrow(RangeError);
    expect(() => cancel(sub(), today)).toThrow(RangeError);
  }
});

test('an unknown plan and the current plan throw a RangeError', () => {
  expect(() => changePlan(sub(), 'gold', 1015)).toThrow(RangeError);
  expect(() => changePlan(sub(), 'team', 1015)).toThrow(RangeError);
});

test('the input is not changed and the result is a new object', () => {
  const input = sub({ planId: 'business', pendingPlanId: 'team' });
  const copy = structuredClone(input);
  expect(changePlan(input, 'basic', 1015).subscription).not.toBe(input);
  expect(changePlan(sub({ ...input, planId: 'basic' }), 'business', 1015).subscription).not.toBe(input);
  expect(cancel(input, 1015).subscription).not.toBe(input);
  expect(input).toEqual(copy);
});
