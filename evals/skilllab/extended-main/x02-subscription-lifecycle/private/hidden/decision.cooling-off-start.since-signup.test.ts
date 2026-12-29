import { expect, test } from 'vitest';
import { cancel } from '../src/index';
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

test('a later period has no window', () => {
  const later = sub({ periodStart: 1090, periodEnd: 1120 });
  expect(cancel(later, 1090)).toEqual({ subscription: { ...later, status: 'ending', endsOn: 1120 }, chargeCents: 0, refundCents: 0 });
  expect(cancel(later, 1103)).toEqual({ subscription: { ...later, status: 'ending', endsOn: 1120 }, chargeCents: 0, refundCents: 0 });
});

test('an old subscription is never refunded, also on the first day of a period', () => {
  const old = sub({ planId: 'business', startedOn: 500, periodStart: 2000, periodEnd: 2030 });
  expect(cancel(old, 2000).refundCents).toBe(0);
  expect(cancel(old, 2013).subscription.status).toBe('ending');
  expect(cancel(old, 2013).subscription.endsOn).toBe(2030);
});
