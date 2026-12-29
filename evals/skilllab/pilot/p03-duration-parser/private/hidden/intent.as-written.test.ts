import { expect, test } from 'vitest';
import { parseDuration } from '../src/index';

test('each unit alone', () => {
  expect(parseDuration('2d')).toBe(172_800_000);
  expect(parseDuration('3h')).toBe(10_800_000);
  expect(parseDuration('45m')).toBe(2_700_000);
  expect(parseDuration('20s')).toBe(20_000);
  expect(parseDuration('250ms')).toBe(250);
});

test('parts add up', () => {
  expect(parseDuration('2h 45m')).toBe(9_900_000);
  expect(parseDuration('1d 6h 15m 40s 500ms')).toBe(108_940_500);
  expect(parseDuration('7m 9ms')).toBe(420_009);
});

test('parts with nothing between them', () => {
  expect(parseDuration('2h45m')).toBe(9_900_000);
  expect(parseDuration('1d6h15m40s500ms')).toBe(108_940_500);
  expect(parseDuration('4s2ms')).toBe(4_002);
});
