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

test('a later period has its own window', () => {
  const later = sub({ periodStart: 1090, periodEnd: 1120 });
  expect(cancel(later, 1090)).toEqual({ subscription: { ...later, status: 'ended', endsOn: 1090 }, chargeCents: 0, refundCents: 3000 });
  expect(cancel(later, 1103)).toEqual({ subscription: { ...later, status: 'ended', endsOn: 1103 }, chargeCents: 0, refundCents: 3000 });
});

test('an old subscription is refunded in the first days of a period', () => {
  const old = sub({ planId: 'business', startedOn: 500, periodStart: 2000, periodEnd: 2030 });
  expect(cancel(old, 2000).refundCents).toBe(9000);
  expect(cancel(old, 2013).subscription.status).toBe('ended');
  expect(cancel(old, 2013).subscription.endsOn).toBe(2013);
  expect(cancel(old, 2014).refundCents).toBe(0);
});
