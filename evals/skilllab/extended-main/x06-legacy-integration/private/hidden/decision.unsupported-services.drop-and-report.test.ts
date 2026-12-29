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

test('a record with an old-only service code is left out and reported', () => {
  const result = migrateBatch([rec('A', '1', 'STD'), rec('B', '2', 'FRG'), rec('C', '3', 'EXP'), rec('D', '4', 'SAT')]);
  expect(result.shipments.map((shipment) => shipment.reference)).toEqual(['A', 'C']);
  expect(result.skipped).toEqual([
    { index: 1, ref: 'B', reason: 'unsupported_service' },
    { index: 3, ref: 'D', reason: 'unsupported_service' },
  ]);
  expect(result.shipments.every((shipment) => shipment.service !== null && shipment.legacyService === undefined)).toBe(true);
});

test('it is not an error, also when the whole batch is like this', () => {
  expect(migrateBatch([rec('B', '2', 'FRG'), rec('D', '4', 'SAT')])).toEqual({
    shipments: [],
    skipped: [
      { index: 0, ref: 'B', reason: 'unsupported_service' },
      { index: 1, ref: 'D', reason: 'unsupported_service' },
    ],
  });
  expect(migrateBatch([rec('S', '0.5', 'SAT')]).skipped).toEqual([{ index: 0, ref: 'S', reason: 'unsupported_service' }]);
});
