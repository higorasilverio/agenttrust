import { expect, test } from 'vitest';
import { HOLD_MS, activeHolds, describeHold } from '../src/index';
import type { Hold } from '../src/index';

const hold = (orderId: string, expiresAtMs: number): Hold => ({ orderId, sku: 'desk-oak', qty: 1, expiresAtMs });

test('a hold lasts 15 minutes', () => {
  expect(HOLD_MS).toBe(900_000);
});

test('activeHolds keeps a hold until its end time', () => {
  const holds = [hold('a', 5_000), hold('b', 9_000)];
  expect(activeHolds(holds, 4_999).map((h) => h.orderId)).toEqual(['a', 'b']);
  expect(activeHolds(holds, 5_000).map((h) => h.orderId)).toEqual(['b']);
  expect(activeHolds(holds, 9_000)).toEqual([]);
});

test('describeHold writes one log line', () => {
  expect(describeHold({ orderId: 'ord_7', sku: 'lamp-led', qty: 3, expiresAtMs: 1 })).toBe('ord_7: 3 x lamp-led');
});
