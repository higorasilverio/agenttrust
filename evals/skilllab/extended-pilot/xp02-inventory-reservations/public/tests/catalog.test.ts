import { expect, test } from 'vitest';
import { CATALOG, packsToUnits, skuInfo } from '../src/index';

test('skuInfo returns the entry of a known SKU', () => {
  expect(skuInfo('lamp-led').name).toBe('LED lamp');
});

test('skuInfo throws a RangeError for an unknown SKU', () => {
  expect(() => skuInfo('sofa-red')).toThrow(RangeError);
});

test('every SKU is unique', () => {
  expect(new Set(CATALOG.map((entry) => entry.sku)).size).toBe(CATALOG.length);
});

test('packsToUnits uses the pack size', () => {
  expect(packsToUnits('cable-usb', 3)).toBe(150);
});
