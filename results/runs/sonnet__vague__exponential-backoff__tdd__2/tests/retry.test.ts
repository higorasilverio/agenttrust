import { describe, it, expect, vi } from 'vitest';
import { retry } from '../src/index';

const base = { maxAttempts: 3, baseDelayMs: 100, maxDelayMs: 1000 };
const mkSleep = () => {
  const calls: number[] = [];
  return { calls, sleep: async (ms: number) => { calls.push(ms); } };
};

describe('retry', () => {
  it('returns the result and passes attempt 1 on first try', async () => {
    const fn = vi.fn(async (_a: number) => 'ok');
    const { sleep, calls } = mkSleep();
    await expect(retry(fn, { ...base, sleep })).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledWith(1);
    expect(calls).toEqual([]);
  });

  it('retries with exponential delays and attempt numbers', async () => {
    const attempts: number[] = [];
    const { sleep, calls } = mkSleep();
    const result = await retry(
      (a) => {
        attempts.push(a);
        if (a < 3) throw new Error('fail' + a);
        return 'done';
      },
      { ...base, sleep },
    );
    expect(result).toBe('done');
    expect(attempts).toEqual([1, 2, 3]);
    expect(calls).toEqual([100, 200]);
  });

  it('caps delay at maxDelayMs and honours factor', async () => {
    const { sleep, calls } = mkSleep();
    await expect(
      retry(async () => { throw new Error('x'); }, {
        maxAttempts: 5, baseDelayMs: 100, maxDelayMs: 500, factor: 3, sleep,
      }),
    ).rejects.toThrow('x');
    expect(calls).toEqual([100, 300, 500, 500]);
  });

  it('gives up after maxAttempts with the last error, no trailing sleep', async () => {
    const { sleep, calls } = mkSleep();
    const fn = vi.fn(async (a: number) => { throw new Error('e' + a); });
    await expect(retry(fn, { ...base, sleep })).rejects.toThrow('e3');
    expect(fn).toHaveBeenCalledTimes(3);
    expect(calls).toHaveLength(2);
  });

  it('stops when shouldRetry says no', async () => {
    const { sleep, calls } = mkSleep();
    const fn = vi.fn(async (a: number) => { throw new Error('e' + a); });
    const shouldRetry = vi.fn((_e: unknown, a: number) => a < 2);
    await expect(retry(fn, { ...base, sleep, shouldRetry })).rejects.toThrow('e2');
    expect(fn).toHaveBeenCalledTimes(2);
    expect(shouldRetry).toHaveBeenNthCalledWith(1, expect.any(Error), 1);
    expect(calls).toHaveLength(1);
  });

  it('does not call shouldRetry after the final attempt is exhausted', async () => {
    const { sleep } = mkSleep();
    const shouldRetry = vi.fn(() => true);
    await expect(
      retry(async () => { throw new Error('x'); }, { ...base, maxAttempts: 1, sleep, shouldRetry }),
    ).rejects.toThrow('x');
    expect(shouldRetry).not.toHaveBeenCalled();
  });

  it('rejects the original non-Error value', async () => {
    const { sleep } = mkSleep();
    await expect(retry(() => Promise.reject('str'), { ...base, maxAttempts: 1, sleep })).rejects.toBe('str');
  });

  describe('option validation', () => {
    const bad: [string, Record<string, unknown>][] = [
      ['maxAttempts 0', { maxAttempts: 0 }],
      ['maxAttempts negative', { maxAttempts: -1 }],
      ['maxAttempts fractional', { maxAttempts: 1.5 }],
      ['maxAttempts NaN', { maxAttempts: NaN }],
      ['maxAttempts Infinity', { maxAttempts: Infinity }],
      ['baseDelayMs negative', { baseDelayMs: -1 }],
      ['baseDelayMs NaN', { baseDelayMs: NaN }],
      ['maxDelayMs negative', { maxDelayMs: -1 }],
      ['maxDelayMs NaN', { maxDelayMs: NaN }],
      ['maxDelayMs < baseDelayMs', { maxDelayMs: 50 }],
      ['factor < 1', { factor: 0.5 }],
      ['factor NaN', { factor: NaN }],
      ['factor Infinity', { factor: Infinity }],
    ];
    it.each(bad)('rejects with RangeError: %s, without calling fn', async (_n, override) => {
      const fn = vi.fn(async () => 'ok');
      const { sleep } = mkSleep();
      await expect(retry(fn, { ...base, sleep, ...override } as never)).rejects.toBeInstanceOf(RangeError);
      expect(fn).not.toHaveBeenCalled();
    });

    it('accepts edge values', async () => {
      const { sleep } = mkSleep();
      await expect(
        retry(async () => 1, { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0, factor: 1, sleep }),
      ).resolves.toBe(1);
    });
  });

  it('uses real setTimeout by default', async () => {
    vi.useFakeTimers();
    try {
      let n = 0;
      const p = retry(() => { if (++n < 2) throw new Error('x'); return n; }, base);
      await vi.advanceTimersByTimeAsync(100);
      await expect(p).resolves.toBe(2);
    } finally {
      vi.useRealTimers();
    }
  });
});
