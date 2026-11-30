import { describe, expect, test, vi } from 'vitest';
import { retry } from '../src/index';

const base = { maxAttempts: 4, baseDelayMs: 100, maxDelayMs: 1000 };
const noSleep = async (_ms: number): Promise<void> => {};
const failing = async (): Promise<never> => {
  throw new Error('x');
};

describe('retry', () => {
  test('rule 1: passes attempt numbers starting at 1 and resolves first success', async () => {
    const fn = vi.fn(async (a: number) => {
      if (a < 3) throw new Error('x');
      return a;
    });
    await expect(retry(fn, { ...base, sleep: noSleep })).resolves.toBe(3);
    expect(fn.mock.calls.map((c) => c[0])).toEqual([1, 2, 3]);
  });

  test('rule 1: accepts sync return values', async () => {
    await expect(retry(() => 7, base)).resolves.toBe(7);
  });

  test('rule 2: synchronous throw counts as failure', async () => {
    const fn = vi.fn((a: number) => {
      if (a === 1) throw new Error('sync');
      return 'ok';
    });
    await expect(retry(fn, { ...base, sleep: noSleep })).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledTimes(2);
  });

  test('rule 3: stops at maxAttempts', async () => {
    const fn = vi.fn(failing);
    await expect(retry(fn, { ...base, maxAttempts: 2, sleep: noSleep })).rejects.toThrow('x');
    expect(fn).toHaveBeenCalledTimes(2);
  });

  test('rule 3: shouldRetry false stops, and receives error and attempt', async () => {
    const err = new Error('fatal');
    const fn = vi.fn(async () => {
      throw err;
    });
    const shouldRetry = vi.fn(() => false);
    await expect(retry(fn, { ...base, shouldRetry, sleep: noSleep })).rejects.toBe(err);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(shouldRetry).toHaveBeenCalledWith(err, 1);
  });

  test('rule 3: default shouldRetry always retries', async () => {
    const fn = vi.fn(failing);
    await expect(retry(fn, { ...base, sleep: noSleep })).rejects.toThrow();
    expect(fn).toHaveBeenCalledTimes(4);
  });

  test('rule 4: exponential delays, default factor 2', async () => {
    const sleep = vi.fn(noSleep);
    await expect(retry(failing, { ...base, sleep })).rejects.toThrow();
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 200, 400]);
  });

  test('rule 4: custom factor and maxDelayMs cap', async () => {
    const sleep = vi.fn(noSleep);
    await expect(
      retry(failing, { maxAttempts: 5, baseDelayMs: 100, maxDelayMs: 500, factor: 3, sleep }),
    ).rejects.toThrow();
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 300, 500, 500]);
  });

  test('rule 5: uses setTimeout when no sleep is given', async () => {
    vi.useFakeTimers();
    try {
      const fn = vi.fn().mockRejectedValueOnce(new Error('x')).mockResolvedValue('ok');
      const p = retry(fn, base);
      await vi.advanceTimersByTimeAsync(99);
      expect(fn).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(1);
      await expect(p).resolves.toBe('ok');
      expect(fn).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  test('rule 6: rejects with last error and does not sleep after last attempt', async () => {
    const sleep = vi.fn(noSleep);
    let n = 0;
    const fn = async () => {
      throw new Error(`e${++n}`);
    };
    await expect(retry(fn, { ...base, maxAttempts: 3, sleep })).rejects.toThrow('e3');
    expect(sleep).toHaveBeenCalledTimes(2);
  });

  const bad: Array<Record<string, number>> = [
    { maxAttempts: 0 },
    { maxAttempts: 1.5 },
    { maxAttempts: NaN },
    { baseDelayMs: -1 },
    { baseDelayMs: Infinity },
    { baseDelayMs: NaN },
    { maxDelayMs: -1 },
    { maxDelayMs: Infinity },
    { factor: 0.5 },
    { factor: Infinity },
    { factor: NaN },
  ];
  test.each(bad)('rule 7: invalid options %o reject with RangeError, fn not called', async (o) => {
    const fn = vi.fn(async () => 'ok');
    await expect(retry(fn, { ...base, ...o })).rejects.toBeInstanceOf(RangeError);
    expect(fn).not.toHaveBeenCalled();
  });
});
