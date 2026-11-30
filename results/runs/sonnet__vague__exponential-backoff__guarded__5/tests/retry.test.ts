import { describe, expect, test, vi } from 'vitest';
import { retry } from '../src/index';

const base = { maxAttempts: 4, baseDelayMs: 10, maxDelayMs: 100 };
const failing = () =>
  vi.fn(async (_a: number): Promise<never> => {
    throw new Error('x');
  });
const delays = (s: ReturnType<typeof vi.fn>) => s.mock.calls.map((c) => c[0]);

describe('retry', () => {
  test('backoff: starts at base, multiplied by factor (default 2)', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    await expect(retry(failing(), { ...base, sleep })).rejects.toThrow('x');
    expect(delays(sleep)).toEqual([10, 20, 40]);
  });
  test('backoff: custom factor', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    await expect(retry(failing(), { ...base, factor: 3, sleep })).rejects.toThrow();
    expect(delays(sleep)).toEqual([10, 30, 90]);
  });
  test('backoff: capped at maxDelayMs', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    await expect(retry(failing(), { ...base, maxAttempts: 5, maxDelayMs: 25, sleep })).rejects.toThrow();
    expect(delays(sleep)).toEqual([10, 20, 25, 25]);
  });
  test('backoff: base above max is capped', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    await expect(retry(failing(), { maxAttempts: 2, baseDelayMs: 500, maxDelayMs: 100, sleep })).rejects.toThrow();
    expect(delays(sleep)).toEqual([100]);
  });
  test('fn receives attempt numbers starting at 1', async () => {
    const fn = failing();
    await expect(retry(fn, { ...base, sleep: async () => {} })).rejects.toThrow();
    expect(fn.mock.calls.map((c) => c[0])).toEqual([1, 2, 3, 4]);
  });
  test('gives up after maxAttempts total, no sleep after last', async () => {
    const fn = failing();
    const sleep = vi.fn(async (_ms: number) => {});
    await expect(retry(fn, { ...base, maxAttempts: 2, sleep })).rejects.toThrow('x');
    expect(fn).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledTimes(1);
  });
  test('caller gets the last error', async () => {
    let n = 0;
    const fn = async () => {
      throw new Error('e' + ++n);
    };
    await expect(retry(fn, { ...base, maxAttempts: 3, sleep: async () => {} })).rejects.toThrow('e3');
  });
  test('shouldRetry false stops, surfaces that error, receives error and attempt', async () => {
    const fn = vi.fn(async (a: number): Promise<never> => {
      throw new Error('e' + a);
    });
    const shouldRetry = vi.fn((_e: unknown, a: number) => a < 2);
    await expect(retry(fn, { ...base, shouldRetry, sleep: async () => {} })).rejects.toThrow('e2');
    expect(fn).toHaveBeenCalledTimes(2);
    expect(shouldRetry.mock.calls[0]![0]).toEqual(new Error('e1'));
    expect(shouldRetry.mock.calls.map((c) => c[1])).toEqual([1, 2]);
  });
  test('supports synchronous fn, sync throw is retried', async () => {
    let n = 0;
    const fn = () => {
      if (++n < 2) throw new Error('s');
      return 'v';
    };
    await expect(retry(fn, { ...base, sleep: async () => {} })).resolves.toBe('v');
  });
  test('default sleep uses setTimeout', async () => {
    vi.useFakeTimers();
    try {
      const fn = vi.fn().mockRejectedValueOnce(new Error('a')).mockResolvedValue('ok');
      const p = retry(fn, { maxAttempts: 2, baseDelayMs: 50, maxDelayMs: 50 });
      await vi.advanceTimersByTimeAsync(49);
      expect(fn).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(1);
      await expect(p).resolves.toBe('ok');
    } finally {
      vi.useRealTimers();
    }
  });
  describe('invalid options reject with RangeError before any work', () => {
    const bad: Array<[string, object]> = [
      ['maxAttempts 0', { maxAttempts: 0 }],
      ['maxAttempts fractional', { maxAttempts: 1.5 }],
      ['maxAttempts NaN', { maxAttempts: NaN }],
      ['baseDelayMs negative', { baseDelayMs: -1 }],
      ['baseDelayMs NaN', { baseDelayMs: NaN }],
      ['maxDelayMs negative', { maxDelayMs: -1 }],
      ['maxDelayMs Infinity', { maxDelayMs: Infinity }],
      ['factor 0.5', { factor: 0.5 }],
      ['factor NaN', { factor: NaN }],
    ];
    test.each(bad)('%s', async (_n, o) => {
      const fn = vi.fn(async () => 1);
      await expect(retry(fn, { ...base, ...o })).rejects.toBeInstanceOf(RangeError);
      expect(fn).not.toHaveBeenCalled();
    });
  });
});
