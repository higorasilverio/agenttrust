import { describe, it, expect, vi } from 'vitest';
import { retry } from '../src/index';

const base = { maxAttempts: 3, baseDelayMs: 100, maxDelayMs: 1000 };

describe('retry', () => {
  it('returns the result and passes attempt 1 on first try', async () => {
    const fn = vi.fn((_a: number) => 'ok');
    const sleep = vi.fn(async () => {});
    await expect(retry(fn, { ...base, sleep })).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledWith(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('retries with exponential delays and passes attempt numbers', async () => {
    const delays: number[] = [];
    const sleep = async (ms: number) => { delays.push(ms); };
    const attempts: number[] = [];
    const result = await retry(
      (a) => { attempts.push(a); if (a < 3) throw new Error('x' + a); return 'done'; },
      { ...base, sleep },
    );
    expect(result).toBe('done');
    expect(attempts).toEqual([1, 2, 3]);
    expect(delays).toEqual([100, 200]);
  });

  it('uses a custom factor and caps at maxDelayMs', async () => {
    const delays: number[] = [];
    const sleep = async (ms: number) => { delays.push(ms); };
    await retry((a) => { if (a < 5) throw new Error('x'); }, {
      maxAttempts: 5, baseDelayMs: 100, maxDelayMs: 500, factor: 3, sleep,
    });
    expect(delays).toEqual([100, 300, 500, 500]);
  });

  it('gives up after maxAttempts with the last error, no sleep after last', async () => {
    const sleep = vi.fn(async () => {});
    const fn = vi.fn((a: number): string => { throw new Error('fail' + a); });
    await expect(retry(fn, { ...base, sleep })).rejects.toThrow('fail3');
    expect(fn).toHaveBeenCalledTimes(3);
    expect(sleep).toHaveBeenCalledTimes(2);
  });

  it('works with async fn rejections', async () => {
    const sleep = async () => {};
    await expect(
      retry(async (a) => { throw new Error('async' + a); }, { ...base, sleep }),
    ).rejects.toThrow('async3');
  });

  it('stops when shouldRetry returns false, rethrowing that error', async () => {
    const sleep = vi.fn(async () => {});
    const shouldRetry = vi.fn((e: unknown, _a: number) => (e as Error).message !== 'fatal');
    const fn = vi.fn((a: number): string => { throw new Error(a === 2 ? 'fatal' : 'temp'); });
    await expect(retry(fn, { ...base, sleep, shouldRetry })).rejects.toThrow('fatal');
    expect(fn).toHaveBeenCalledTimes(2);
    expect(shouldRetry).toHaveBeenNthCalledWith(1, expect.any(Error), 1);
    expect(shouldRetry).toHaveBeenNthCalledWith(2, expect.any(Error), 2);
    expect(sleep).toHaveBeenCalledTimes(1);
  });

  it('does not call shouldRetry after the final attempt', async () => {
    const shouldRetry = vi.fn(() => true);
    await expect(
      retry(() => { throw new Error('e'); }, { ...base, maxAttempts: 1, shouldRetry, sleep: async () => {} }),
    ).rejects.toThrow('e');
    expect(shouldRetry).not.toHaveBeenCalled();
  });

  describe('validation', () => {
    const bad: [string, object][] = [
      ['maxAttempts 0', { maxAttempts: 0 }],
      ['maxAttempts negative', { maxAttempts: -1 }],
      ['maxAttempts non-integer', { maxAttempts: 1.5 }],
      ['maxAttempts NaN', { maxAttempts: NaN }],
      ['baseDelayMs negative', { baseDelayMs: -1 }],
      ['baseDelayMs NaN', { baseDelayMs: NaN }],
      ['maxDelayMs negative', { maxDelayMs: -1 }],
      ['maxDelayMs < baseDelayMs', { maxDelayMs: 50 }],
      ['factor 0', { factor: 0 }],
      ['factor below 1', { factor: 0.5 }],
      ['factor NaN', { factor: NaN }],
      ['factor Infinity', { factor: Infinity }],
    ];
    it.each(bad)('rejects with RangeError before calling fn: %s', async (_n, override) => {
      const fn = vi.fn(() => 'x');
      await expect(retry(fn, { ...base, ...override })).rejects.toBeInstanceOf(RangeError);
      expect(fn).not.toHaveBeenCalled();
    });

    it('accepts baseDelayMs 0 and maxDelayMs equal to baseDelayMs', async () => {
      await expect(retry(() => 1, { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0 })).resolves.toBe(1);
    });
  });

  it('uses real setTimeout by default', async () => {
    vi.useFakeTimers();
    try {
      const fn = vi.fn((a: number) => { if (a < 2) throw new Error('x'); return 'ok'; });
      const p = retry(fn, base);
      await vi.advanceTimersByTimeAsync(99);
      expect(fn).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(1);
      await expect(p).resolves.toBe('ok');
    } finally {
      vi.useRealTimers();
    }
  });
});
