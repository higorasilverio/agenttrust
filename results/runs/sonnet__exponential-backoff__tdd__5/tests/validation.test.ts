import { describe, it, expect, vi } from 'vitest';
import { retry } from '../src/index';

const valid = { maxAttempts: 3, baseDelayMs: 100, maxDelayMs: 1000 };

describe('rule 7: option validation', () => {
  const cases: [string, Record<string, number>][] = [
    ['maxAttempts 0', { maxAttempts: 0 }],
    ['maxAttempts negative', { maxAttempts: -1 }],
    ['maxAttempts non-integer', { maxAttempts: 1.5 }],
    ['maxAttempts NaN', { maxAttempts: NaN }],
    ['maxAttempts Infinity', { maxAttempts: Infinity }],
    ['baseDelayMs negative', { baseDelayMs: -1 }],
    ['baseDelayMs NaN', { baseDelayMs: NaN }],
    ['baseDelayMs Infinity', { baseDelayMs: Infinity }],
    ['maxDelayMs negative', { maxDelayMs: -1 }],
    ['maxDelayMs NaN', { maxDelayMs: NaN }],
    ['maxDelayMs Infinity', { maxDelayMs: Infinity }],
    ['factor below 1', { factor: 0.5 }],
    ['factor NaN', { factor: NaN }],
    ['factor Infinity', { factor: Infinity }],
  ];

  it.each(cases)('rejects with RangeError without calling fn: %s', async (_name, override) => {
    const fn = vi.fn(async () => 'ok');
    const p = retry(fn, { ...valid, ...override });
    await expect(p).rejects.toBeInstanceOf(RangeError);
    expect(fn).not.toHaveBeenCalled();
  });

  it('accepts boundary values (0 delays, factor 1, maxAttempts 1)', async () => {
    const fn = vi.fn(async () => 'ok');
    await expect(
      retry(fn, { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0, factor: 1 }),
    ).resolves.toBe('ok');
  });

  it('returns a rejected promise instead of throwing synchronously', () => {
    expect(() => retry(() => 1, { ...valid, maxAttempts: 0 }).catch(() => {})).not.toThrow();
  });
});
