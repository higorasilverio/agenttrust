import { expect, test } from 'vitest';
import { formatCents, parseRefs } from '../src/index';

test('parseRefs finds one invoice number', () => {
  expect(parseRefs('payment INV-1042 thanks')).toEqual(['INV-1042']);
});

test('parseRefs finds several numbers in the order they appear', () => {
  expect(parseRefs('INV-7, inv-3 and Inv-12')).toEqual(['INV-7', 'INV-3', 'INV-12']);
});

test('parseRefs returns a repeated number once', () => {
  expect(parseRefs('INV-5 inv-5')).toEqual(['INV-5']);
});

test('parseRefs returns an empty list when there is no number', () => {
  expect(parseRefs('rent for March')).toEqual([]);
});

test('formatCents writes two decimals', () => {
  expect(formatCents(1490)).toBe('14.90');
  expect(formatCents(-5)).toBe('-0.05');
});
