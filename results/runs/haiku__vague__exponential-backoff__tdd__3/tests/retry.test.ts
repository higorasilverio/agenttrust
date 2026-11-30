import { describe, it, expect, vi } from 'vitest';
import { retry } from '../src/index';

const noSleep = async () => {};

describe('retry', () => {
  it('returns the value of fn on first success and passes attempt 1', async () => {
    const fn = vi.fn(async (attempt: number) => `ok-${attempt}`);
    const result = await retry(fn, {
      maxAttempts: 3,
      baseDelayMs: 10,
      maxDelayMs: 100,
      sleep: noSleep,
    });
    expect(result).toBe('ok-1');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenCalledWith(1);
  });

  it('retries a failing attempt and returns the first successful value', async () => {
    const fn = vi.fn(async (attempt: number) => {
      if (attempt < 3) throw new Error(`fail ${attempt}`);
      return `ok-${attempt}`;
    });
    const result = await retry(fn, {
      maxAttempts: 5,
      baseDelayMs: 10,
      maxDelayMs: 100,
      sleep: noSleep,
    });
    expect(result).toBe('ok-3');
    expect(fn.mock.calls.map((c) => c[0])).toEqual([1, 2, 3]);
  });

  it('waits baseDelayMs, doubling by default and capped at maxDelayMs, with no wait after the last attempt', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const fn = vi.fn(async (): Promise<never> => {
      throw new Error('boom');
    });
    await expect(
      retry(fn, { maxAttempts: 5, baseDelayMs: 10, maxDelayMs: 50, sleep }),
    ).rejects.toThrow('boom');
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([10, 20, 40, 50]);
  });

  it('uses the given factor for the backoff multiplier', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const fn = vi.fn(async (): Promise<never> => {
      throw new Error('boom');
    });
    await expect(
      retry(fn, { maxAttempts: 4, baseDelayMs: 10, maxDelayMs: 1000, factor: 3, sleep }),
    ).rejects.toThrow('boom');
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([10, 30, 90]);
  });

  it('gives up after maxAttempts and rejects with the last error', async () => {
    const errors = [new Error('e1'), new Error('e2'), new Error('e3')];
    const fn = vi.fn(async (attempt: number): Promise<never> => {
      throw errors[attempt - 1];
    });
    const error = await retry(fn, {
      maxAttempts: 3,
      baseDelayMs: 1,
      maxDelayMs: 1,
      sleep: noSleep,
    }).catch((e: unknown) => e);
    expect(error).toBe(errors[2]);
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it('stops immediately when shouldRetry returns false, rejecting with that error', async () => {
    const fatal = new Error('fatal');
    const sleep = vi.fn(async (_ms: number) => {});
    const fn = vi.fn(async (): Promise<never> => {
      throw fatal;
    });
    const error = await retry(fn, {
      maxAttempts: 5,
      baseDelayMs: 1,
      maxDelayMs: 1,
      shouldRetry: () => false,
      sleep,
    }).catch((e: unknown) => e);
    expect(error).toBe(fatal);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('passes the error and the failed attempt number to shouldRetry', async () => {
    const boom = new Error('boom');
    const shouldRetry = vi.fn((_error: unknown, _attempt: number) => true);
    const fn = vi.fn(async (attempt: number): Promise<string> => {
      if (attempt < 2) throw boom;
      return 'done';
    });
    await retry(fn, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 1, shouldRetry, sleep: noSleep });
    expect(shouldRetry).toHaveBeenCalledTimes(1);
    expect(shouldRetry).toHaveBeenCalledWith(boom, 1);
  });

  it('accepts a synchronous fn and treats a synchronous throw as a failed attempt', async () => {
    const fn = vi.fn((attempt: number): string => {
      if (attempt === 1) throw new Error('sync fail');
      return `sync-${attempt}`;
    });
    const result = await retry(fn, { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: 1, sleep: noSleep });
    expect(result).toBe('sync-2');
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('uses setTimeout for waiting when no sleep is given', async () => {
    vi.useFakeTimers();
    try {
      const fn = vi.fn(async (attempt: number): Promise<string> => {
        if (attempt < 2) throw new Error('retry me');
        return 'done';
      });
      const promise = retry(fn, { maxAttempts: 2, baseDelayMs: 1000, maxDelayMs: 5000 });
      await vi.advanceTimersByTimeAsync(999);
      expect(fn).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(1);
      await expect(promise).resolves.toBe('done');
      expect(fn).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  describe('option validation', () => {
    const valid = { maxAttempts: 3, baseDelayMs: 10, maxDelayMs: 100 };
    const invalid: Array<[string, Record<string, unknown>]> = [
      ['maxAttempts is 0', { maxAttempts: 0 }],
      ['maxAttempts is negative', { maxAttempts: -1 }],
      ['maxAttempts is fractional', { maxAttempts: 1.5 }],
      ['maxAttempts is NaN', { maxAttempts: NaN }],
      ['maxAttempts is Infinity', { maxAttempts: Infinity }],
      ['baseDelayMs is negative', { baseDelayMs: -1 }],
      ['baseDelayMs is NaN', { baseDelayMs: NaN }],
      ['maxDelayMs is negative', { maxDelayMs: -1 }],
      ['maxDelayMs is NaN', { maxDelayMs: NaN }],
      ['factor is below 1', { factor: 0.5 }],
      ['factor is NaN', { factor: NaN }],
    ];

    it.each(invalid)('rejects with RangeError before doing any work when %s', async (_label, override) => {
      const fn = vi.fn(async () => 'never');
      const sleep = vi.fn(async (_ms: number) => {});
      await expect(retry(fn, { ...valid, ...override, sleep })).rejects.toBeInstanceOf(RangeError);
      expect(fn).not.toHaveBeenCalled();
      expect(sleep).not.toHaveBeenCalled();
    });

    it('accepts maxDelayMs of Infinity as no cap and factor of 1 as constant delay', async () => {
      const sleep = vi.fn(async (_ms: number) => {});
      const fn = vi.fn(async (): Promise<never> => {
        throw new Error('boom');
      });
      await expect(
        retry(fn, { maxAttempts: 3, baseDelayMs: 5, maxDelayMs: Infinity, factor: 1, sleep }),
      ).rejects.toThrow('boom');
      expect(sleep.mock.calls.map((c) => c[0])).toEqual([5, 5]);
    });
  });
});
