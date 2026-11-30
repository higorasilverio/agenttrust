import { describe, it, expect, vi } from 'vitest';
import { retry } from '../src/index';

const base = { maxAttempts: 3, baseDelayMs: 100, maxDelayMs: 1000 };
const fakeSleep = () => {
  const calls: number[] = [];
  return { calls, sleep: async (ms: number) => { calls.push(ms); } };
};

describe('retry', () => {
  it('returns the result on first success, passing attempt 1', async () => {
    const fn = vi.fn(async (a: number) => `ok${a}`);
    const { sleep, calls } = fakeSleep();
    expect(await retry(fn, { ...base, sleep })).toBe('ok1');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(calls).toEqual([]);
  });

  it('retries failures, passing attempt numbers and sleeping with exponential delays', async () => {
    const attempts: number[] = [];
    const { sleep, calls } = fakeSleep();
    const result = await retry(
      (a) => {
        attempts.push(a);
        if (a < 3) throw new Error('boom' + a);
        return 'done';
      },
      { ...base, maxAttempts: 5, sleep },
    );
    expect(result).toBe('done');
    expect(attempts).toEqual([1, 2, 3]);
    expect(calls).toEqual([100, 200]);
  });

  it('caps delays at maxDelayMs and honours a custom factor', async () => {
    const { sleep, calls } = fakeSleep();
    await expect(
      retry(() => { throw new Error('x'); }, { maxAttempts: 6, baseDelayMs: 100, maxDelayMs: 500, factor: 3, sleep }),
    ).rejects.toThrow('x');
    expect(calls).toEqual([100, 300, 500, 500, 500]);
  });

  it('stops when shouldRetry returns false and rejects with that error', async () => {
    const { sleep, calls } = fakeSleep();
    const shouldRetry = vi.fn((e: unknown, a: number) => a < 2);
    const fn = vi.fn((a: number) => { throw new Error('e' + a); });
    await expect(retry(fn, { ...base, maxAttempts: 10, shouldRetry, sleep })).rejects.toThrow('e2');
    expect(fn).toHaveBeenCalledTimes(2);
    expect(shouldRetry).toHaveBeenNthCalledWith(1, expect.any(Error), 1);
    expect(shouldRetry).toHaveBeenNthCalledWith(2, expect.any(Error), 2);
    expect(calls).toEqual([100]);
  });

  it('does not call shouldRetry after the final attempt', async () => {
    const { sleep } = fakeSleep();
    const shouldRetry = vi.fn(() => true);
    await expect(retry(() => { throw new Error('x'); }, { ...base, maxAttempts: 2, shouldRetry, sleep })).rejects.toThrow('x');
    expect(shouldRetry).toHaveBeenCalledTimes(1);
  });

  it('uses real setTimeout by default', async () => {
    vi.useFakeTimers();
    try {
      let n = 0;
      const p = retry(() => { if (++n < 2) throw new Error('x'); return 'ok'; }, { ...base, baseDelayMs: 50 });
      await vi.advanceTimersByTimeAsync(49);
      expect(n).toBe(1);
      await vi.advanceTimersByTimeAsync(1);
      expect(await p).toBe('ok');
    } finally {
      vi.useRealTimers();
    }
  });

  describe('option validation', () => {
    const bad: [string, Partial<Record<keyof typeof base | 'factor', number>>][] = [
      ['maxAttempts 0', { maxAttempts: 0 }],
      ['maxAttempts negative', { maxAttempts: -1 }],
      ['maxAttempts fractional', { maxAttempts: 1.5 }],
      ['maxAttempts NaN', { maxAttempts: NaN }],
      ['maxAttempts Infinity', { maxAttempts: Infinity }],
      ['baseDelayMs negative', { baseDelayMs: -1 }],
      ['baseDelayMs NaN', { baseDelayMs: NaN }],
      ['baseDelayMs Infinity', { baseDelayMs: Infinity }],
      ['maxDelayMs negative', { maxDelayMs: -1 }],
      ['maxDelayMs NaN', { maxDelayMs: NaN }],
      ['factor below 1', { factor: 0.5 }],
      ['factor NaN', { factor: NaN }],
      ['factor Infinity', { factor: Infinity }],
    ];
    it.each(bad)('rejects with RangeError before calling fn: %s', async (_name, override) => {
      const fn = vi.fn(async () => 'x');
      const sleep = vi.fn(async () => {});
      await expect(retry(fn, { ...base, ...override, sleep })).rejects.toBeInstanceOf(RangeError);
      expect(fn).not.toHaveBeenCalled();
      expect(sleep).not.toHaveBeenCalled();
    });

    it('accepts boundary values', async () => {
      const { sleep } = fakeSleep();
      expect(await retry(() => 1, { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0, factor: 1, sleep })).toBe(1);
    });
  });

  it('rejects with the last error after maxAttempts, without sleeping after the last one', async () => {
    const { sleep, calls } = fakeSleep();
    const fn = vi.fn(async (a: number) => { throw new Error('e' + a); });
    await expect(retry(fn, { ...base, sleep })).rejects.toThrow('e3');
    expect(fn).toHaveBeenCalledTimes(3);
    expect(calls).toEqual([100, 200]);
  });
});
