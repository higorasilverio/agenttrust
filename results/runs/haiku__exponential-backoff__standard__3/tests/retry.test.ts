import { describe, it, expect, vi } from 'vitest';
import { retry } from '../src/index';

const noSleep = async () => {};

describe('retry', () => {
  it('resolves with the first successful attempt value', async () => {
    const fn = vi.fn(async (attempt: number) => {
      if (attempt < 3) throw new Error('fail');
      return `ok-${attempt}`;
    });
    const result = await retry(fn, { maxAttempts: 5, baseDelayMs: 1, maxDelayMs: 10, sleep: noSleep });
    expect(result).toBe('ok-3');
    expect(fn).toHaveBeenCalledTimes(3);
    expect(fn.mock.calls.map((c) => c[0])).toEqual([1, 2, 3]);
  });

  it('returns a synchronous value without retrying', async () => {
    const fn = vi.fn((_attempt: number) => 42);
    await expect(retry(fn, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 10, sleep: noSleep })).resolves.toBe(42);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('treats a synchronous throw as a failed attempt', async () => {
    const fn = vi.fn((attempt: number) => {
      if (attempt === 1) throw new Error('sync');
      return 'done';
    });
    await expect(retry(fn, { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: 10, sleep: noSleep })).resolves.toBe('done');
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('rejects with the last error after maxAttempts and does not wait after the last attempt', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const errors = [new Error('e1'), new Error('e2'), new Error('e3')];
    const fn = vi.fn(async (attempt: number) => {
      throw errors[attempt - 1];
    });
    await expect(retry(fn, { maxAttempts: 3, baseDelayMs: 100, maxDelayMs: 1000, sleep })).rejects.toBe(errors[2]);
    expect(fn).toHaveBeenCalledTimes(3);
    // waits only between attempts: after 1 and after 2
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 200]);
  });

  it('uses exponential delays with the default factor of 2', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const fn = vi.fn(async () => {
      throw new Error('x');
    });
    await expect(retry(fn, { maxAttempts: 5, baseDelayMs: 100, maxDelayMs: 100000, sleep })).rejects.toThrow('x');
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 200, 400, 800]);
  });

  it('honors a custom factor', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const fn = vi.fn(async () => {
      throw new Error('x');
    });
    await expect(retry(fn, { maxAttempts: 4, baseDelayMs: 10, maxDelayMs: 10000, factor: 3, sleep })).rejects.toThrow();
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([10, 30, 90]);
  });

  it('caps each delay at maxDelayMs', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const fn = vi.fn(async () => {
      throw new Error('x');
    });
    await expect(retry(fn, { maxAttempts: 5, baseDelayMs: 100, maxDelayMs: 250, sleep })).rejects.toThrow();
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 200, 250, 250]);
  });

  it('does not retry when shouldRetry returns false and rejects with that error', async () => {
    const fatal = new Error('fatal');
    const sleep = vi.fn(async (_ms: number) => {});
    const fn = vi.fn(async () => {
      throw fatal;
    });
    const shouldRetry = vi.fn((_e: unknown, _attempt: number) => false);
    await expect(
      retry(fn, { maxAttempts: 5, baseDelayMs: 1, maxDelayMs: 10, shouldRetry, sleep }),
    ).rejects.toBe(fatal);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
    expect(shouldRetry).toHaveBeenCalledWith(fatal, 1);
  });

  it('passes the error and attempt number to shouldRetry', async () => {
    const e1 = new Error('one');
    const e2 = new Error('two');
    const fn = vi.fn(async (attempt: number) => {
      throw attempt === 1 ? e1 : e2;
    });
    const shouldRetry = vi.fn((_e: unknown, attempt: number) => attempt < 2);
    await expect(
      retry(fn, { maxAttempts: 5, baseDelayMs: 1, maxDelayMs: 10, shouldRetry, sleep: noSleep }),
    ).rejects.toBe(e2);
    expect(shouldRetry.mock.calls).toEqual([
      [e1, 1],
      [e2, 2],
    ]);
  });

  it('uses setTimeout when no sleep is given', async () => {
    vi.useFakeTimers();
    try {
      const fn = vi.fn(async (attempt: number) => {
        if (attempt < 2) throw new Error('x');
        return 'ok';
      });
      const p = retry(fn, { maxAttempts: 2, baseDelayMs: 500, maxDelayMs: 1000 });
      await vi.advanceTimersByTimeAsync(499);
      expect(fn).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(1);
      await expect(p).resolves.toBe('ok');
      expect(fn).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('with maxAttempts 1 calls fn once and does not sleep', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const fn = vi.fn(async () => {
      throw new Error('only');
    });
    await expect(retry(fn, { maxAttempts: 1, baseDelayMs: 1, maxDelayMs: 1, sleep })).rejects.toThrow('only');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });
});

describe('retry option validation', () => {
  const base = { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 10, sleep: noSleep };

  const invalid: Array<[string, Record<string, unknown>]> = [
    ['maxAttempts 0', { maxAttempts: 0 }],
    ['maxAttempts negative', { maxAttempts: -1 }],
    ['maxAttempts non-integer', { maxAttempts: 1.5 }],
    ['maxAttempts NaN', { maxAttempts: NaN }],
    ['maxAttempts Infinity', { maxAttempts: Infinity }],
    ['baseDelayMs negative', { baseDelayMs: -1 }],
    ['baseDelayMs Infinity', { baseDelayMs: Infinity }],
    ['baseDelayMs NaN', { baseDelayMs: NaN }],
    ['maxDelayMs negative', { maxDelayMs: -5 }],
    ['maxDelayMs Infinity', { maxDelayMs: Infinity }],
    ['factor 0.5', { factor: 0.5 }],
    ['factor NaN', { factor: NaN }],
    ['factor Infinity', { factor: Infinity }],
  ];

  it.each(invalid)('rejects with RangeError and never calls fn: %s', async (_name, override) => {
    const fn = vi.fn(async () => 'never');
    await expect(retry(fn, { ...base, ...override } as any)).rejects.toBeInstanceOf(RangeError);
    expect(fn).not.toHaveBeenCalled();
  });

  it('accepts boundary values: maxAttempts 1, zero delays, factor 1', async () => {
    const fn = vi.fn(async () => 'ok');
    await expect(
      retry(fn, { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0, factor: 1, sleep: noSleep }),
    ).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledTimes(1);
  });
});
