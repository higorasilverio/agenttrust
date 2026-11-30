import { describe, expect, it, vi } from 'vitest';
import { retry } from '../src/index';

const noSleep = async (_ms: number): Promise<void> => {};

describe('retry', () => {
  it('returns the result on first success without sleeping', async () => {
    const sleep = vi.fn(noSleep);
    const fn = vi.fn(async (attempt: number) => `ok-${attempt}`);

    await expect(
      retry(fn, { maxAttempts: 3, baseDelayMs: 10, maxDelayMs: 100, sleep }),
    ).resolves.toBe('ok-1');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('passes the attempt number (1-based) to fn', async () => {
    const seen: number[] = [];
    const result = await retry(
      (attempt) => {
        seen.push(attempt);
        if (attempt < 3) throw new Error('boom');
        return 'done';
      },
      { maxAttempts: 5, baseDelayMs: 1, maxDelayMs: 1, sleep: noSleep },
    );
    expect(result).toBe('done');
    expect(seen).toEqual([1, 2, 3]);
  });

  it('accepts a synchronous fn', async () => {
    await expect(
      retry(() => 42, { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0 }),
    ).resolves.toBe(42);
  });

  it('uses exponential backoff with default factor 2', async () => {
    const sleep = vi.fn(noSleep);
    const fn = vi.fn(async () => {
      throw new Error('fail');
    });

    await expect(
      retry(fn, { maxAttempts: 5, baseDelayMs: 100, maxDelayMs: 10_000, sleep }),
    ).rejects.toThrow('fail');

    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 200, 400, 800]);
  });

  it('honours a custom factor', async () => {
    const sleep = vi.fn(noSleep);
    await expect(
      retry(
        async () => {
          throw new Error('fail');
        },
        { maxAttempts: 4, baseDelayMs: 10, maxDelayMs: 1000, factor: 3, sleep },
      ),
    ).rejects.toThrow('fail');

    expect(sleep.mock.calls.map((c) => c[0])).toEqual([10, 30, 90]);
  });

  it('caps the delay at maxDelayMs', async () => {
    const sleep = vi.fn(noSleep);
    await expect(
      retry(
        async () => {
          throw new Error('fail');
        },
        { maxAttempts: 6, baseDelayMs: 100, maxDelayMs: 250, sleep },
      ),
    ).rejects.toThrow('fail');

    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 200, 250, 250, 250]);
  });

  it('gives up after maxAttempts total attempts and rethrows the last error', async () => {
    const fn = vi.fn(async (attempt: number) => {
      throw new Error(`err-${attempt}`);
    });

    await expect(
      retry(fn, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 1, sleep: noSleep }),
    ).rejects.toThrow('err-3');
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it('maxAttempts of 1 means no retries', async () => {
    const sleep = vi.fn(noSleep);
    const fn = vi.fn(async () => {
      throw new Error('once');
    });

    await expect(
      retry(fn, { maxAttempts: 1, baseDelayMs: 1, maxDelayMs: 1, sleep }),
    ).rejects.toThrow('once');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('stops early when shouldRetry returns false and rethrows that error', async () => {
    const fatal = new Error('fatal');
    const fn = vi.fn(async (attempt: number) => {
      if (attempt === 1) throw new Error('transient');
      throw fatal;
    });
    const sleep = vi.fn(noSleep);

    await expect(
      retry(fn, {
        maxAttempts: 5,
        baseDelayMs: 1,
        maxDelayMs: 1,
        sleep,
        shouldRetry: (error) => error !== fatal,
      }),
    ).rejects.toBe(fatal);
    expect(fn).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledTimes(1);
  });

  it('passes the error and failed attempt number to shouldRetry', async () => {
    const err = new Error('x');
    const shouldRetry = vi.fn(() => true);
    await expect(
      retry(
        async () => {
          throw err;
        },
        { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 1, sleep: noSleep, shouldRetry },
      ),
    ).rejects.toBe(err);

    expect(shouldRetry.mock.calls).toEqual([
      [err, 1],
      [err, 2],
    ]);
  });

  it('does not call shouldRetry after the final attempt', async () => {
    const shouldRetry = vi.fn(() => true);
    await expect(
      retry(
        async () => {
          throw new Error('x');
        },
        { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: 1, sleep: noSleep, shouldRetry },
      ),
    ).rejects.toThrow('x');
    expect(shouldRetry).toHaveBeenCalledTimes(1);
  });

  it('succeeds after transient failures', async () => {
    let calls = 0;
    const result = await retry(
      async () => {
        calls++;
        if (calls < 3) throw new Error('flaky');
        return 'ok';
      },
      { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 1, sleep: noSleep },
    );
    expect(result).toBe('ok');
    expect(calls).toBe(3);
  });

  it('uses setTimeout-based sleep by default', async () => {
    vi.useFakeTimers();
    try {
      const promise = retry(
        async (attempt) => {
          if (attempt === 1) throw new Error('first');
          return 'ok';
        },
        { maxAttempts: 2, baseDelayMs: 500, maxDelayMs: 500 },
      );
      let settled = false;
      promise.then(() => (settled = true));

      await vi.advanceTimersByTimeAsync(499);
      expect(settled).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      await expect(promise).resolves.toBe('ok');
    } finally {
      vi.useRealTimers();
    }
  });

  describe('option validation', () => {
    const base = { baseDelayMs: 1, maxDelayMs: 10, sleep: noSleep };

    it.each([
      ['maxAttempts 0', { maxAttempts: 0 }],
      ['maxAttempts negative', { maxAttempts: -1 }],
      ['maxAttempts fractional', { maxAttempts: 1.5 }],
      ['maxAttempts NaN', { maxAttempts: NaN }],
      ['baseDelayMs negative', { maxAttempts: 2, baseDelayMs: -1 }],
      ['baseDelayMs Infinity', { maxAttempts: 2, baseDelayMs: Infinity }],
      ['maxDelayMs negative', { maxAttempts: 2, maxDelayMs: -5 }],
      ['maxDelayMs NaN', { maxAttempts: 2, maxDelayMs: NaN }],
      ['factor below 1', { maxAttempts: 2, factor: 0.5 }],
      ['factor NaN', { maxAttempts: 2, factor: NaN }],
    ])('rejects with RangeError before calling fn: %s', async (_name, override) => {
      const fn = vi.fn(async () => 'never');
      const sleep = vi.fn(noSleep);
      const options = { ...base, sleep, ...override } as Parameters<typeof retry>[1];

      await expect(retry(fn, options)).rejects.toBeInstanceOf(RangeError);
      expect(fn).not.toHaveBeenCalled();
      expect(sleep).not.toHaveBeenCalled();
    });
  });
});
