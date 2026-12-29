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

test('the old time is read as UTC', () => {
  expect(pickupAt('2024-03-05 14:30')).toBe('2024-03-05T14:30:00.000Z');
  expect(pickupAt('2024-07-01 10:00')).toBe('2024-07-01T10:00:00.000Z');
  expect(pickupAt('2024-11-20 09:05')).toBe('2024-11-20T09:05:00.000Z');
});

test('a time just after midnight stays on the same day', () => {
  expect(pickupAt('2024-01-01 01:15')).toBe('2024-01-01T01:15:00.000Z');
  expect(pickupAt('2024-03-01 00:00')).toBe('2024-03-01T00:00:00.000Z');
});
