import { expect, test } from 'vitest';
import { BatchError, LEGACY_SERVICES, buildLegacyLine, formatLegacyTime, splitForLegacyApi, toIsoUtc } from '../src/index';

test('formatLegacyTime writes the partner server time', () => {
  expect(formatLegacyTime(Date.UTC(2024, 2, 5, 12, 30))).toBe('2024-03-05 14:30');
  expect(formatLegacyTime(Date.UTC(2024, 6, 1, 8, 0))).toBe('2024-07-01 10:00');
  expect(formatLegacyTime(Date.UTC(2023, 11, 31, 23, 15))).toBe('2024-01-01 01:15');
});

test('toIsoUtc writes UTC with milliseconds', () => {
  expect(toIsoUtc(Date.UTC(2024, 2, 5, 12, 30))).toBe('2024-03-05T12:30:00.000Z');
});

test('every old service code is in the table', () => {
  expect(Object.keys(LEGACY_SERVICES).sort()).toEqual(['ECO', 'EXP', 'FRG', 'SAT', 'STD']);
  expect(LEGACY_SERVICES.EXP).toBe('express');
});

test('the old line keeps the field order', () => {
  expect(buildLegacyLine({ ref: 'SO-1', weight: '2.5', service: 'STD', pickup: '2024-03-05 14:30', depot: 'D07' })).toBe('SO-1|2.5|STD|2024-03-05 14:30|D07');
  expect(buildLegacyLine({ ref: 'SO-2', weight: '1', service: 'ECO', pickup: '2024-03-06 09:00' })).toBe('SO-2|1|ECO|2024-03-06 09:00|');
});

test('the old client splits a list into calls of 50', () => {
  const list = Array.from({ length: 120 }, (_, index) => ({ ref: `SO-${index}`, weight: '1', service: 'STD', pickup: '2024-03-05 14:30' }));
  expect(splitForLegacyApi(list).map((call) => call.length)).toEqual([50, 50, 20]);
});

test('a BatchError is a RangeError with a list of positions', () => {
  const error = new BatchError('too many records', []);
  expect(error).toBeInstanceOf(RangeError);
  expect(error.indexes).toEqual([]);
});
