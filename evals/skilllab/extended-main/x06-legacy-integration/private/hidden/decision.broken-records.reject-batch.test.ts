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

test('one broken record or more stops the whole batch', () => {
  const error = thrownBy(() => migrateBatch([rec('A'), rec('B', 'abc'), rec('C', '2', 'EXP'), rec('D', '1', 'STD', '2024-02-30 10:00'), rec('E', '1', 'XYZ')]));
  expect(error).toBeInstanceOf(BatchError);
  expect((error as BatchError).indexes).toEqual([1, 3, 4]);
  const single = thrownBy(() => migrateBatch([rec('A'), rec('B'), rec('C', '2,5')]));
  expect(single).toBeInstanceOf(BatchError);
  expect((single as BatchError).indexes).toEqual([2]);
});

test('a batch of only broken records lists every position', () => {
  const error = thrownBy(() => migrateBatch([rec('', '1'), rec('G', '0'), rec('H', '1', 'ECO', 'tomorrow'), rec('I', '-1'), rec('J', '1', 'STD', '2024-03-05 24:00'), rec('K', '')]));
  expect(error).toBeInstanceOf(BatchError);
  expect((error as BatchError).indexes).toEqual([0, 1, 2, 3, 4, 5]);
});
