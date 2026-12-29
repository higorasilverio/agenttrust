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

test('one good record becomes one shipment in the new format', () => {
  const result = migrateBatch([{ ref: 'SO-10442', weight: '2.5', service: 'STD', pickup: '2024-03-05 14:30', depot: 'D07' }]);
  expect(result.skipped).toEqual([]);
  expect(result.shipments).toEqual([{ reference: 'SO-10442', weightGrams: 2500, service: 'standard', pickupAt: expect.any(String) }]);
  expect('depot' in result.shipments[0]!).toBe(false);
  expect(result.shipments[0]!.legacyService).toBeUndefined();
});

test('the weight text becomes whole grams', () => {
  const weights = ['0.075', '12', '1.5', '0.001', '10.25', '3.000', '0.1', '29.999'];
  const result = migrateBatch(weights.map((weight, index) => rec(`W-${index}`, weight)));
  expect(result.shipments.map((shipment) => shipment.weightGrams)).toEqual([75, 12000, 1500, 1, 10250, 3000, 100, 29999]);
});

test('the three normal service codes use the table', () => {
  const result = migrateBatch([rec('A', '1', 'STD'), rec('B', '1', 'EXP'), rec('C', '1', 'ECO')]);
  expect(result.shipments.map((shipment) => shipment.service)).toEqual(['standard', 'express', 'economy']);
  expect(result.skipped).toEqual([]);
});

test('pickupAt is a UTC ISO time with milliseconds, and a later pickup stays later', () => {
  const pickups = ['2024-03-05 06:15', '2024-03-05 14:30', '2024-03-06 00:45', '2024-12-31 23:59'];
  const times = migrateBatch(pickups.map((pickup, index) => rec(`P-${index}`, '1', 'STD', pickup))).shipments.map((shipment) => shipment.pickupAt);
  for (const time of times) expect(time).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00\.000Z$/);
  expect(times.map((time) => time.slice(14, 16))).toEqual(['15', '30', '45', '59']);
  expect([...times].sort()).toEqual(times);
  expect(new Set(times).size).toBe(4);
});

test('the same ref twice: the first is used, every later one is skipped as a duplicate', () => {
  const result = migrateBatch([rec('A', '1'), rec('B', '2'), rec('A', '3'), rec('C', '4'), rec('A', '5'), rec('B', '6')]);
  expect(result.shipments.map((shipment) => [shipment.reference, shipment.weightGrams])).toEqual([['A', 1000], ['B', 2000], ['C', 4000]]);
  expect(result.skipped).toEqual([
    { index: 2, ref: 'A', reason: 'duplicate' },
    { index: 4, ref: 'A', reason: 'duplicate' },
    { index: 5, ref: 'B', reason: 'duplicate' },
  ]);
});

test('a batch with more than 200 records throws a BatchError with no positions', () => {
  const many = Array.from({ length: 201 }, (_, index) => rec(`M-${index}`));
  const error = thrownBy(() => migrateBatch(many));
  expect(error).toBeInstanceOf(BatchError);
  expect((error as BatchError).indexes).toEqual([]);
});

test('a batch with exactly 200 records is converted', () => {
  const full = Array.from({ length: 200 }, (_, index) => rec(`M-${index}`));
  const result = migrateBatch(full);
  expect(result.shipments).toHaveLength(200);
  expect(result.skipped).toEqual([]);
});

test('an empty batch gives two empty lists', () => {
  expect(migrateBatch([])).toEqual({ shipments: [], skipped: [] });
});

test('the shipments keep the order of the input', () => {
  const refs = ['Z-9', 'A-1', 'M-5', 'B-2', 'Y-8'];
  expect(migrateBatch(refs.map((ref) => rec(ref, '1', 'EXP'))).shipments.map((shipment) => shipment.reference)).toEqual(refs);
});

test('the input is not changed', () => {
  const input = [{ ref: 'A', weight: '2.5', service: 'ECO', pickup: '2024-03-05 14:30', depot: 'D07' }, rec('B'), rec('A')];
  const copy = structuredClone(input);
  migrateBatch(input);
  expect(input).toEqual(copy);
});
