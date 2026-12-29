import { expect, test } from 'vitest';
import { BatchError, migrateBatch } from '../src/index';
import type { LegacyShipment } from '../src/index';

const rec = (ref: string, weight = '1', service = 'STD', pickup = '2024-03-05 14:30'): LegacyShipment => ({ ref, weight, service, pickup });
const thrownBy = (run: () => unknown): unknown => {
  try {
    run();
  } catch (error) {
    return error;
  }
  return null;
};

const pickupAt = (pickup: string): string => migrateBatch([rec('A', '1', 'STD', pickup)]).shipments[0]!.pickupAt;

test('the old time is two hours ahead of UTC, all year', () => {
  expect(pickupAt('2024-03-05 14:30')).toBe('2024-03-05T12:30:00.000Z');
  expect(pickupAt('2024-07-01 10:00')).toBe('2024-07-01T08:00:00.000Z');
  expect(pickupAt('2024-11-20 09:05')).toBe('2024-11-20T07:05:00.000Z');
});

test('a time just after midnight moves to the day before', () => {
  expect(pickupAt('2024-01-01 01:15')).toBe('2023-12-31T23:15:00.000Z');
  expect(pickupAt('2024-03-01 00:00')).toBe('2024-02-29T22:00:00.000Z');
});
