import { describe, it, expect, vi } from 'vitest';
import { retry } from '../src/index';

const noSleep = async (_ms: number): Promise<void> => {};

describe('retry: basic behaviour', () => {
  it('returns the value on first success without retrying', async () => {
    const fn = vi.fn(async (_attempt: number) => 'ok');
    const result = await retry(fn, { maxAttempts: 3, baseDelayMs: 10, maxDelayMs: 100, sleep: noSleep });
    expect(result).toBe('ok');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenCalledWith(1);
  });

  it('retries a failing operation until it succeeds, passing 1-based attempt numbers', async () => {
    const fn = vi.fn(async (attempt: number) => {
      if (attempt < 3) throw new Error(`fail ${attempt}`);
      return `done on ${attempt}`;
    });
    const result = await retry(fn, { maxAttempts: 5, baseDelayMs: 1, maxDelayMs: 10, sleep: noSleep });
    expect(result).toBe('done on 3');
    expect(fn.mock.calls.map((c) => c[0])).toEqual([1, 2, 3]);
  });

  it('accepts a synchronous fn', async () => {
    const result = await retry((attempt) => attempt * 10, { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0 });
    expect(result).toBe(10);
  });
});

describe('retry: exponential backoff', () => {
  const failAlways = async (): Promise<never> => {
    throw new Error('boom');
  };

  it('waits baseDelayMs first, then multiplies by factor after each failure', async () => {
    const sleep = vi.fn(noSleep);
    await expect(
      retry(failAlways, { maxAttempts: 5, baseDelayMs: 100, maxDelayMs: 10_000, factor: 3, sleep }),
    ).rejects.toThrow('boom');
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 300, 900, 2700]);
  });

  it('defaults factor to 2', async () => {
    const sleep = vi.fn(noSleep);
    await expect(
      retry(failAlways, { maxAttempts: 4, baseDelayMs: 50, maxDelayMs: 10_000, sleep }),
    ).rejects.toThrow('boom');
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([50, 100, 200]);
  });

  it('never waits longer than maxDelayMs', async () => {
    const sleep = vi.fn(noSleep);
    await expect(
      retry(failAlways, { maxAttempts: 6, baseDelayMs: 100, maxDelayMs: 250, sleep }),
    ).rejects.toThrow('boom');
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 200, 250, 250, 250]);
  });

  it('does not sleep after the final attempt', async () => {
    const sleep = vi.fn(noSleep);
    await expect(
      retry(failAlways, { maxAttempts: 2, baseDelayMs: 10, maxDelayMs: 100, sleep }),
    ).rejects.toThrow('boom');
    expect(sleep).toHaveBeenCalledTimes(1);
  });
});

describe('retry: giving up', () => {
  it('stops after maxAttempts total attempts and rethrows the last error', async () => {
    const fn = vi.fn(async (attempt: number) => {
      throw new Error(`error ${attempt}`);
    });
    await expect(
      retry(fn, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 10, sleep: noSleep }),
    ).rejects.toThrow('error 3');
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it('stops immediately when shouldRetry returns false, rethrowing that error', async () => {
    const fatal = new Error('fatal');
    const fn = vi.fn(async (attempt: number) => {
      if (attempt === 1) throw new Error('transient');
      throw fatal;
    });
    await expect(
      retry(fn, {
        maxAttempts: 5,
        baseDelayMs: 1,
        maxDelayMs: 10,
        sleep: noSleep,
        shouldRetry: (error) => error !== fatal,
      }),
    ).rejects.toBe(fatal);
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('passes the error and the failed attempt number to shouldRetry', async () => {
    const boom = new Error('boom');
    const shouldRetry = vi.fn(() => true);
    await expect(
      retry(async () => { throw boom; }, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 10, sleep: noSleep, shouldRetry }),
    ).rejects.toBe(boom);
    expect(shouldRetry.mock.calls).toEqual([[boom, 1], [boom, 2]]);
  });
});

describe('retry: default sleep', () => {
  it('waits on setTimeout between attempts when no sleep option is given', async () => {
    vi.useFakeTimers();
    try {
      const fn = vi.fn(async (attempt: number) => {
        if (attempt === 1) throw new Error('first');
        return 'second';
      });
      const promise = retry(fn, { maxAttempts: 2, baseDelayMs: 1000, maxDelayMs: 5000 });
      await vi.advanceTimersByTimeAsync(999);
      expect(fn).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(1);
      await expect(promise).resolves.toBe('second');
      expect(fn).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('retry: option validation', () => {
  const valid = { maxAttempts: 3, baseDelayMs: 10, maxDelayMs: 100, factor: 2, sleep: noSleep };

  it.each([
    ['maxAttempts 0', { maxAttempts: 0 }],
    ['maxAttempts negative', { maxAttempts: -1 }],
    ['maxAttempts fractional', { maxAttempts: 1.5 }],
    ['maxAttempts NaN', { maxAttempts: NaN }],
    ['maxAttempts Infinity', { maxAttempts: Infinity }],
    ['baseDelayMs negative', { baseDelayMs: -1 }],
    ['baseDelayMs NaN', { baseDelayMs: NaN }],
    ['maxDelayMs negative', { maxDelayMs: -5 }],
    ['maxDelayMs NaN', { maxDelayMs: NaN }],
    ['factor below 1', { factor: 0.5 }],
    ['factor NaN', { factor: NaN }],
  ])('rejects with RangeError before calling fn when %s', async (_label, override) => {
    const fn = vi.fn(async () => 'ok');
    const sleep = vi.fn(noSleep);
    await expect(retry(fn, { ...valid, ...override, sleep })).rejects.toBeInstanceOf(RangeError);
    expect(fn).not.toHaveBeenCalled();
    expect(sleep).not.toHaveBeenCalled();
  });
});
