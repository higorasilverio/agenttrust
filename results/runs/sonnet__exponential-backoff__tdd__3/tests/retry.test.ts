import { describe, it, expect, vi } from 'vitest';
import { retry } from '../src/index';

const base = { maxAttempts: 3, baseDelayMs: 100, maxDelayMs: 10000 };
const mkSleep = () => vi.fn(async (_ms: number) => {});

describe('retry', () => {
  it('resolves with first success, attempt starts at 1', async () => {
    const fn = vi.fn(async (a: number) => `ok${a}`);
    await expect(retry(fn, { ...base, sleep: mkSleep() })).resolves.toBe('ok1');
    expect(fn).toHaveBeenCalledTimes(1);
  });
  it('accepts sync return values', async () => {
    await expect(retry(() => 5, { ...base, sleep: mkSleep() })).resolves.toBe(5);
  });
  it('retries rejected promises until success', async () => {
    const fn = vi.fn(async (a: number) => {
      if (a < 3) throw new Error('fail' + a);
      return 'done';
    });
    await expect(retry(fn, { ...base, sleep: mkSleep() })).resolves.toBe('done');
    expect(fn.mock.calls.map((c) => c[0])).toEqual([1, 2, 3]);
  });
  it('retries synchronous throws', async () => {
    const fn = vi.fn((a: number) => {
      if (a < 2) throw new Error('sync');
      return 'done';
    });
    await expect(retry(fn, { ...base, sleep: mkSleep() })).resolves.toBe('done');
  });
  it('rejects with the last error after maxAttempts, no sleep after last', async () => {
    const sleep = mkSleep();
    const fn = vi.fn(async (a: number) => {
      throw new Error('fail' + a);
    });
    await expect(retry(fn, { ...base, sleep })).rejects.toThrow('fail3');
    expect(fn).toHaveBeenCalledTimes(3);
    expect(sleep).toHaveBeenCalledTimes(2);
  });
  it('stops when shouldRetry returns false, passing error and attempt', async () => {
    const err = new Error('fatal');
    const fn = vi.fn(async () => {
      throw err;
    });
    const shouldRetry = vi.fn(() => false);
    const sleep = mkSleep();
    await expect(retry(fn, { ...base, shouldRetry, sleep })).rejects.toBe(err);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(shouldRetry).toHaveBeenCalledWith(err, 1);
    expect(sleep).not.toHaveBeenCalled();
  });
  it('shouldRetry true continues; receives attempt numbers', async () => {
    const shouldRetry = vi.fn(() => true);
    const fn = async () => {
      throw new Error('x');
    };
    await expect(retry(fn, { ...base, shouldRetry, sleep: mkSleep() })).rejects.toThrow('x');
    expect(shouldRetry.mock.calls.map((c: unknown[]) => c[1])).toEqual([1, 2]);
  });
  it('waits base * 2^(n-1) by default', async () => {
    const sleep = mkSleep();
    const fn = async () => {
      throw new Error('x');
    };
    await expect(retry(fn, { ...base, maxAttempts: 4, sleep })).rejects.toThrow('x');
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 200, 400]);
  });
  it('uses custom factor and caps at maxDelayMs', async () => {
    const sleep = mkSleep();
    const fn = async () => {
      throw new Error('x');
    };
    await expect(
      retry(fn, { maxAttempts: 5, baseDelayMs: 100, maxDelayMs: 500, factor: 3, sleep }),
    ).rejects.toThrow('x');
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 300, 500, 500]);
  });
  it('uses setTimeout when no sleep is given', async () => {
    vi.useFakeTimers();
    try {
      const fn = vi.fn(async (a: number) => {
        if (a < 2) throw new Error('x');
        return 'ok';
      });
      const p = retry(fn, base);
      await vi.advanceTimersByTimeAsync(99);
      expect(fn).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(1);
      await expect(p).resolves.toBe('ok');
    } finally {
      vi.useRealTimers();
    }
  });
  describe('validation', () => {
    const cases: [string, Partial<Record<string, number>>][] = [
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
    it.each(cases)('rejects with RangeError and never calls fn: %s', async (_name, override) => {
      const fn = vi.fn(async () => 'x');
      const p = retry(fn, { ...base, ...override, sleep: mkSleep() });
      await expect(p).rejects.toBeInstanceOf(RangeError);
      expect(fn).not.toHaveBeenCalled();
    });
    it('accepts boundary values (zero delays, factor 1)', async () => {
      const sleep = mkSleep();
      const fn = async () => {
        throw new Error('x');
      };
      await expect(
        retry(fn, { maxAttempts: 3, baseDelayMs: 0, maxDelayMs: 0, factor: 1, sleep }),
      ).rejects.toThrow('x');
      expect(sleep.mock.calls.map((c) => c[0])).toEqual([0, 0]);
    });
  });
  it('maxAttempts 1 never retries', async () => {
    const sleep = mkSleep();
    const fn = vi.fn(async () => {
      throw new Error('x');
    });
    await expect(retry(fn, { ...base, maxAttempts: 1, sleep })).rejects.toThrow('x');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });
});
