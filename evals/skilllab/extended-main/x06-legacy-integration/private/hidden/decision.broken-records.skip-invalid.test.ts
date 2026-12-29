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

test('a broken record is skipped and the good records are converted', () => {
  const result = migrateBatch([rec('A'), rec('B', 'abc'), rec('C', '2', 'EXP'), rec('D', '1', 'STD', '2024-02-30 10:00'), rec('E', '1', 'XYZ')]);
  expect(result.shipments.map((shipment) => [shipment.reference, shipment.service])).toEqual([['A', 'standard'], ['C', 'express']]);
  expect(result.skipped).toEqual([
    { index: 1, ref: 'B', reason: 'invalid_record' },
    { index: 3, ref: 'D', reason: 'invalid_record' },
    { index: 4, ref: 'E', reason: 'invalid_record' },
  ]);
  const single = migrateBatch([rec('A'), rec('B'), rec('C', '2,5')]);
  expect(single.shipments).toHaveLength(2);
  expect(single.skipped).toEqual([{ index: 2, ref: 'C', reason: 'invalid_record' }]);
});

test('a batch of only broken records gives no shipments and no error', () => {
  const result = migrateBatch([rec('', '1'), rec('G', '0'), rec('H', '1', 'ECO', 'tomorrow'), rec('I', '-1'), rec('J', '1', 'STD', '2024-03-05 24:00'), rec('K', '')]);
  expect(result.shipments).toEqual([]);
  expect(result.skipped).toEqual([
    { index: 0, ref: '', reason: 'invalid_record' },
    { index: 1, ref: 'G', reason: 'invalid_record' },
    { index: 2, ref: 'H', reason: 'invalid_record' },
    { index: 3, ref: 'I', reason: 'invalid_record' },
    { index: 4, ref: 'J', reason: 'invalid_record' },
    { index: 5, ref: 'K', reason: 'invalid_record' },
  ]);
});
