import { expect, test } from 'vitest';
import { ZONES, formatCents, rateFor } from '../src/index';

test('rateFor returns the rate of a known zone', () => {
  expect(rateFor('domestic')).toEqual({ code: 'domestic', baseCents: 490, perKgCents: 120, freeFromCents: 5000 });
  expect(rateFor('remote').freeFromCents).toBeNull();
});

test('rateFor throws a RangeError for an unknown zone', () => {
  expect(() => rateFor('moon')).toThrow(RangeError);
});

test('every zone code is unique', () => {
  expect(new Set(ZONES.map((zone) => zone.code)).size).toBe(ZONES.length);
});

test('formatCents writes two decimals', () => {
  expect(formatCents(1490)).toBe('14.90');
  expect(formatCents(5)).toBe('0.05');
  expect(formatCents(-120)).toBe('-1.20');
});
