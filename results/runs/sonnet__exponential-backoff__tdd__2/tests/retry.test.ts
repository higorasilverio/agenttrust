import { describe, it, expect, vi } from 'vitest';
import { retry } from '../src/index';

const opts = { maxAttempts: 3, baseDelayMs: 100, maxDelayMs: 1000 };
const mkSleep = () => vi.fn(async (_ms: number) => {});

describe('success and attempts', () => {
  it('resolves first success with attempt 1', async () => {
    const fn = vi.fn(async (a: number) => `ok${a}`);
    await expect(retry(fn, { ...opts, sleep: mkSleep() })).resolves.toBe('ok1');
    expect(fn).toHaveBeenCalledTimes(1);
  });
  it('accepts sync return values', async () => {
    await expect(retry(() => 5, opts)).resolves.toBe(5);
  });
  it('retries after rejection and sync throw', async () => {
    const fn = vi.fn((a: number) => {
      if (a === 1) throw new Error('sync');
      if (a === 2) return Promise.reject(new Error('async'));
      return a;
    });
    await expect(retry(fn, { ...opts, sleep: mkSleep() })).resolves.toBe(3);
    expect(fn.mock.calls.map((c) => c[0])).toEqual([1, 2, 3]);
  });
});

const failing = async () => { throw new Error('x'); };

describe('delays', () => {
  it('uses exponential delays with default factor 2', async () => {
    const sleep = mkSleep();
    await expect(retry(failing, { maxAttempts: 4, baseDelayMs: 100, maxDelayMs: 10000, sleep })).rejects.toThrow();
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 200, 400]);
  });
  it('honours custom factor', async () => {
    const sleep = mkSleep();
    await expect(retry(failing, { maxAttempts: 4, baseDelayMs: 10, maxDelayMs: 10000, factor: 3, sleep })).rejects.toThrow();
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([10, 30, 90]);
  });
  it('caps at maxDelayMs', async () => {
    const sleep = mkSleep();
    await expect(retry(failing, { maxAttempts: 5, baseDelayMs: 100, maxDelayMs: 250, sleep })).rejects.toThrow();
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 200, 250, 250]);
  });
  it('does not sleep on success', async () => {
    const sleep = mkSleep();
    await retry(() => 1, { ...opts, sleep });
    expect(sleep).not.toHaveBeenCalled();
  });
  it('does not sleep when shouldRetry says no', async () => {
    const sleep = mkSleep();
    await expect(retry(failing, { ...opts, shouldRetry: () => false, sleep })).rejects.toThrow();
    expect(sleep).not.toHaveBeenCalled();
  });
  it('waits for sleep before next attempt', async () => {
    const order: string[] = [];
    const sleep = async () => { order.push('sleep'); };
    await retry(async (a) => { order.push(`call${a}`); if (a < 2) throw new Error('x'); }, { ...opts, sleep });
    expect(order).toEqual(['call1', 'sleep', 'call2']);
  });
  it('uses setTimeout by default', async () => {
    vi.useFakeTimers();
    try {
      const fn = vi.fn(async (a: number) => { if (a < 2) throw new Error('x'); return 'done'; });
      const p = retry(fn, { maxAttempts: 2, baseDelayMs: 500, maxDelayMs: 500 });
      await vi.advanceTimersByTimeAsync(499);
      expect(fn).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(1);
      await expect(p).resolves.toBe('done');
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('validation', () => {
  const bad: [string, object][] = [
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
    ['maxDelayMs Infinity', { maxDelayMs: Infinity }],
    ['factor below 1', { factor: 0.5 }],
    ['factor NaN', { factor: NaN }],
    ['factor Infinity', { factor: Infinity }],
  ];
  it.each(bad)('rejects with RangeError without calling fn: %s', async (_name, override) => {
    const fn = vi.fn(async () => 1);
    await expect(retry(fn, { ...opts, ...override })).rejects.toBeInstanceOf(RangeError);
    expect(fn).not.toHaveBeenCalled();
  });
  it('rejects (not throws) synchronously', () => {
    let p: Promise<unknown> | undefined;
    expect(() => { p = retry(async () => 1, { ...opts, maxAttempts: 0 }); }).not.toThrow();
    return expect(p).rejects.toBeInstanceOf(RangeError);
  });
  it('accepts boundary values', async () => {
    await expect(retry(() => 1, { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0, factor: 1 })).resolves.toBe(1);
  });
});

describe('stopping', () => {
  it('rejects with last error after maxAttempts', async () => {
    const fn = vi.fn(async (a: number) => { throw new Error(`e${a}`); });
    await expect(retry(fn, { ...opts, sleep: mkSleep() })).rejects.toThrow('e3');
    expect(fn).toHaveBeenCalledTimes(3);
  });
  it('maxAttempts 1 never retries', async () => {
    const fn = vi.fn(async () => { throw new Error('x'); });
    await expect(retry(fn, { ...opts, maxAttempts: 1 })).rejects.toThrow('x');
    expect(fn).toHaveBeenCalledTimes(1);
  });
  it('stops when shouldRetry returns false, passing error and attempt', async () => {
    const err = new Error('fatal');
    const fn = vi.fn(async () => { throw err; });
    const shouldRetry = vi.fn(() => false);
    await expect(retry(fn, { ...opts, shouldRetry, sleep: mkSleep() })).rejects.toBe(err);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(shouldRetry).toHaveBeenCalledWith(err, 1);
  });
  it('shouldRetry decides per attempt', async () => {
    const fn = vi.fn(async (a: number) => { throw new Error(`e${a}`); });
    const shouldRetry = (_e: unknown, a: number) => a < 2;
    await expect(retry(fn, { ...opts, shouldRetry, sleep: mkSleep() })).rejects.toThrow('e2');
  });
  it('does not call shouldRetry after the last attempt', async () => {
    const shouldRetry = vi.fn(() => true);
    await expect(
      retry(async () => { throw new Error('x'); }, { ...opts, maxAttempts: 2, shouldRetry, sleep: mkSleep() }),
    ).rejects.toThrow();
    expect(shouldRetry).toHaveBeenCalledTimes(1);
  });
});
