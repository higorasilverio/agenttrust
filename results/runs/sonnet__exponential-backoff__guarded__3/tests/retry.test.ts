import { describe, expect, test, vi } from 'vitest';
import { retry } from '../src/index';

const base = { maxAttempts: 3, baseDelayMs: 100, maxDelayMs: 1000 };
const noSleep = async (_ms: number) => {};
const failing = () =>
  vi.fn(async (_a: number): Promise<string> => {
    throw new Error('x');
  });

describe('retry', () => {
  test('rule 1: passes attempt numbers from 1 and resolves first success', async () => {
    const fn = vi.fn((a: number) => (a < 3 ? Promise.reject(new Error('x')) : Promise.resolve(a)));
    await expect(retry(fn, { ...base, sleep: noSleep })).resolves.toBe(3);
    expect(fn.mock.calls.map((c) => c[0])).toEqual([1, 2, 3]);
  });

  test('rule 2: synchronous throw counts as failure', async () => {
    const fn = vi.fn((a: number) => {
      if (a === 1) throw new Error('sync');
      return 'ok';
    });
    await expect(retry(fn, { ...base, sleep: noSleep })).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledTimes(2);
  });

  test('rule 3: maxAttempts limits attempts', async () => {
    const fn = failing();
    await expect(retry(fn, { ...base, maxAttempts: 1, sleep: noSleep })).rejects.toThrow('x');
    expect(fn).toHaveBeenCalledTimes(1);
  });

  test('rule 3: shouldRetry false stops retrying and receives error and attempt', async () => {
    const err = new Error('fatal');
    const fn = vi.fn(async (_a: number): Promise<string> => {
      throw err;
    });
    const shouldRetry = vi.fn((_e: unknown, _a: number) => false);
    await expect(retry(fn, { ...base, shouldRetry, sleep: noSleep })).rejects.toBe(err);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(shouldRetry).toHaveBeenCalledWith(err, 1);
  });

  test('rule 3: shouldRetry true continues', async () => {
    const fn = failing();
    const shouldRetry = vi.fn((_e: unknown, _a: number) => true);
    await expect(retry(fn, { ...base, shouldRetry, sleep: noSleep })).rejects.toThrow('x');
    expect(fn).toHaveBeenCalledTimes(3);
    expect(shouldRetry.mock.calls.map((c) => c[1])).toEqual([1, 2]);
  });

  test('rule 4: exponential delays, default factor 2', async () => {
    const sleep = vi.fn(noSleep);
    await expect(retry(failing(), { ...base, maxAttempts: 4, sleep })).rejects.toThrow();
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 200, 400]);
  });

  test('rule 4: custom factor and maxDelayMs cap', async () => {
    const sleep = vi.fn(noSleep);
    await expect(
      retry(failing(), { maxAttempts: 5, baseDelayMs: 100, maxDelayMs: 250, factor: 3, sleep }),
    ).rejects.toThrow();
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 250, 250, 250]);
  });

  test('rule 5: uses setTimeout when no sleep given', async () => {
    vi.useFakeTimers();
    try {
      let calls = 0;
      const p = retry(async () => {
        if (++calls < 2) throw new Error('x');
        return 'ok';
      }, base);
      await vi.advanceTimersByTimeAsync(99);
      expect(calls).toBe(1);
      await vi.advanceTimersByTimeAsync(1);
      await expect(p).resolves.toBe('ok');
      expect(calls).toBe(2);
    } finally {
      vi.useRealTimers();
    }
  });

  test('rule 6: rejects with last error and does not sleep after last attempt', async () => {
    const sleep = vi.fn(noSleep);
    let n = 0;
    const fn = async (): Promise<string> => {
      throw new Error(`e${++n}`);
    };
    await expect(retry(fn, { ...base, sleep })).rejects.toThrow('e3');
    expect(sleep).toHaveBeenCalledTimes(2);
  });

  test('rule 7: invalid options reject with RangeError and never call fn', async () => {
    const bad = [
      { maxAttempts: 0 }, { maxAttempts: 1.5 }, { maxAttempts: NaN }, { maxAttempts: -1 },
      { baseDelayMs: -1 }, { baseDelayMs: Infinity }, { baseDelayMs: NaN },
      { maxDelayMs: -1 }, { maxDelayMs: Infinity }, { maxDelayMs: NaN },
      { factor: 0.5 }, { factor: Infinity }, { factor: NaN },
    ];
    for (const o of bad) {
      const fn = vi.fn(async () => 'ok');
      await expect(retry(fn, { ...base, ...o })).rejects.toBeInstanceOf(RangeError);
      expect(fn).not.toHaveBeenCalled();
    }
  });

  test('rule 7: boundary values are valid', async () => {
    await expect(
      retry(async () => 'ok', { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0, factor: 1 }),
    ).resolves.toBe('ok');
  });
});
