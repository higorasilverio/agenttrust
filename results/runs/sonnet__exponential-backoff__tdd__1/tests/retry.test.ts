import { describe, it, expect, vi } from 'vitest';
import { retry } from '../src/index';

const base = { maxAttempts: 3, baseDelayMs: 100, maxDelayMs: 10000 };
const noSleep = () => vi.fn(async (_ms: number) => {});
const failing = (msg = 'x') =>
  vi.fn(async (_a: number): Promise<never> => {
    throw new Error(msg);
  });

describe('rule 1: success', () => {
  it('resolves with first success, attempt starts at 1', async () => {
    const fn = vi.fn(async (_a: number) => 'ok');
    await expect(retry(fn, { ...base, sleep: noSleep() })).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenCalledWith(1);
  });
  it('accepts sync return values', async () => {
    await expect(retry(() => 5, { ...base, sleep: noSleep() })).resolves.toBe(5);
  });
});

describe('rules 4, 5: delays', () => {
  const delays = async (opts: Partial<Parameters<typeof retry>[1]>) => {
    const sleep = noSleep();
    await expect(
      retry(failing(), { ...base, maxAttempts: 5, ...opts, sleep }),
    ).rejects.toThrow('x');
    return sleep.mock.calls.map((c) => c[0]);
  };
  it('doubles by default: 100, 200, 400, 800', async () => {
    expect(await delays({})).toEqual([100, 200, 400, 800]);
  });
  it('uses custom factor', async () => {
    expect(await delays({ factor: 3 })).toEqual([100, 300, 900, 2700]);
  });
  it('caps at maxDelayMs', async () => {
    expect(await delays({ maxDelayMs: 300 })).toEqual([100, 200, 300, 300]);
  });
  it('factor 1 gives constant delay', async () => {
    expect(await delays({ factor: 1 })).toEqual([100, 100, 100, 100]);
  });
  it('waits before the next attempt, not concurrently', async () => {
    const order: string[] = [];
    const sleep = vi.fn(async (_ms: number) => {
      order.push('sleep');
    });
    const fn = vi.fn(async (a: number) => {
      order.push('call' + a);
      if (a < 2) throw new Error('x');
      return 1;
    });
    await retry(fn, { ...base, sleep });
    expect(order).toEqual(['call1', 'sleep', 'call2']);
  });
  it('uses setTimeout when sleep is not given', async () => {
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
      expect(fn).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('rule 7: validation', () => {
  const invalid: [string, object][] = [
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
  it.each(invalid)('rejects with RangeError and never calls fn: %s', async (_name, override) => {
    const fn = vi.fn(async (_a: number) => 'ok');
    const p = retry(fn, { ...base, ...override, sleep: noSleep() });
    await expect(p).rejects.toBeInstanceOf(RangeError);
    expect(fn).not.toHaveBeenCalled();
  });
  it('accepts boundary values', async () => {
    const opts = { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0, factor: 1, sleep: noSleep() };
    await expect(retry(() => 'ok', opts)).resolves.toBe('ok');
  });
});

describe('rules 2, 3, 6: retrying', () => {
  it('retries after rejection and passes attempt numbers', async () => {
    const fn = vi.fn(async (a: number) => {
      if (a < 3) throw new Error('fail' + a);
      return 'done';
    });
    await expect(retry(fn, { ...base, sleep: noSleep() })).resolves.toBe('done');
    expect(fn.mock.calls.map((c) => c[0])).toEqual([1, 2, 3]);
  });
  it('retries after synchronous throw', async () => {
    const fn = vi.fn((a: number) => {
      if (a < 2) throw new Error('sync');
      return 'ok';
    });
    await expect(retry(fn, { ...base, sleep: noSleep() })).resolves.toBe('ok');
  });
  it('rejects with last error after maxAttempts', async () => {
    const fn = vi.fn(async (a: number): Promise<never> => {
      throw new Error('e' + a);
    });
    await expect(retry(fn, { ...base, sleep: noSleep() })).rejects.toThrow('e3');
    expect(fn).toHaveBeenCalledTimes(3);
  });
  it('maxAttempts 1 never retries and never sleeps', async () => {
    const sleep = noSleep();
    const fn = failing();
    await expect(retry(fn, { ...base, maxAttempts: 1, sleep })).rejects.toThrow('x');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });
  it('does not sleep after the last attempt', async () => {
    const sleep = noSleep();
    await expect(retry(failing(), { ...base, sleep })).rejects.toThrow('x');
    expect(sleep).toHaveBeenCalledTimes(2);
  });
  it('stops when shouldRetry returns false, receiving error and attempt', async () => {
    const err = new Error('fatal');
    const shouldRetry = vi.fn((_e: unknown, _a: number) => false);
    const fn = vi.fn(async (_a: number): Promise<never> => {
      throw err;
    });
    await expect(retry(fn, { ...base, shouldRetry, sleep: noSleep() })).rejects.toBe(err);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(shouldRetry).toHaveBeenCalledWith(err, 1);
  });
  it('shouldRetry is not consulted after the last attempt', async () => {
    const shouldRetry = vi.fn((_e: unknown, _a: number) => true);
    await expect(
      retry(failing(), { ...base, maxAttempts: 2, shouldRetry, sleep: noSleep() }),
    ).rejects.toThrow('x');
    expect(shouldRetry).toHaveBeenCalledTimes(1);
  });
});
