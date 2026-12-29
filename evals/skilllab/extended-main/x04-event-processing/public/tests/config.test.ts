import { expect, test } from 'vitest';
import { AttemptCounter, DEFAULT_CONFIG, checkConfig, emptyStats, retryDelayMs } from '../src/index';

test('checkConfig takes the default config', () => {
  expect(() => checkConfig(DEFAULT_CONFIG)).not.toThrow();
});

test('checkConfig throws a RangeError for bad values', () => {
  expect(() => checkConfig({ ...DEFAULT_CONFIG, maxAttempts: 0 })).toThrow(RangeError);
  expect(() => checkConfig({ ...DEFAULT_CONFIG, maxAttempts: 2.5 })).toThrow(RangeError);
  expect(() => checkConfig({ ...DEFAULT_CONFIG, maxAgeMs: -1 })).toThrow(RangeError);
  expect(() => checkConfig({ ...DEFAULT_CONFIG, dedupTtlMs: 0 })).toThrow(RangeError);
});

test('AttemptCounter counts per id', () => {
  const counter = new AttemptCounter();
  expect(counter.next('a')).toBe(1);
  expect(counter.next('a')).toBe(2);
  expect(counter.next('b')).toBe(1);
  counter.clear('a');
  expect(counter.count('a')).toBe(0);
  expect(counter.count('b')).toBe(1);
});

test('retryDelayMs doubles and stops at the maximum', () => {
  expect(retryDelayMs(1)).toBe(30_000);
  expect(retryDelayMs(2)).toBe(60_000);
  expect(retryDelayMs(10)).toBe(480_000);
  expect(() => retryDelayMs(0)).toThrow(RangeError);
});

test('emptyStats starts every status at 0', () => {
  expect(emptyStats()).toEqual({ done: 0, retry: 0, parked: 0, duplicate: 0, late: 0 });
});
