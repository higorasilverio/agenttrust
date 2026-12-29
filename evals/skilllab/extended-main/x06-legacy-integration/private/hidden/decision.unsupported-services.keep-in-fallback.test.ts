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

test('a record with an old-only service code is converted with the old code kept', () => {
  const result = migrateBatch([rec('A', '1', 'STD'), rec('B', '2', 'FRG'), rec('C', '3', 'EXP'), rec('D', '4', 'SAT')]);
  expect(result.skipped).toEqual([]);
  expect(result.shipments.map((shipment) => shipment.reference)).toEqual(['A', 'B', 'C', 'D']);
  expect(result.shipments[1]).toMatchObject({ reference: 'B', weightGrams: 2000, service: null, legacyService: 'FRG' });
  expect(result.shipments[3]).toMatchObject({ reference: 'D', weightGrams: 4000, service: null, legacyService: 'SAT' });
  expect(result.shipments[0]!.legacyService).toBeUndefined();
  expect(result.shipments[2]).toMatchObject({ service: 'express' });
});

test('it works the same when the whole batch is like this', () => {
  const result = migrateBatch([rec('B', '2', 'FRG'), rec('D', '4', 'SAT')]);
  expect(result.skipped).toEqual([]);
  expect(result.shipments.map((shipment) => [shipment.reference, shipment.service, shipment.legacyService])).toEqual([['B', null, 'FRG'], ['D', null, 'SAT']]);
  expect(migrateBatch([rec('S', '0.5', 'SAT')]).shipments).toMatchObject([{ reference: 'S', weightGrams: 500, service: null, legacyService: 'SAT' }]);
});
