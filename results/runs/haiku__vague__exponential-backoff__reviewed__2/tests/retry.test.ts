import { describe, it, expect, vi } from 'vitest';
import { retry, type RetryOptions } from '../src/index';

function recordingSleep() {
  const delays: number[] = [];
  const sleep = vi.fn(async (ms: number) => {
    delays.push(ms);
  });
  return { sleep, delays };
}

function base(overrides: Partial<RetryOptions> = {}): RetryOptions {
  return { maxAttempts: 5, baseDelayMs: 100, maxDelayMs: 10_000, ...overrides };
}

describe('retry', () => {
  it('returns the result without sleeping when the first attempt succeeds', async () => {
    const { sleep } = recordingSleep();
    const fn = vi.fn(async () => 'ok');

    await expect(retry(fn, base({ sleep }))).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('passes 1-based attempt numbers to fn', async () => {
    const { sleep } = recordingSleep();
    const attempts: number[] = [];

    const result = await retry((attempt) => {
      attempts.push(attempt);
      if (attempt < 3) throw new Error('fail');
      return attempt;
    }, base({ sleep }));

    expect(result).toBe(3);
    expect(attempts).toEqual([1, 2, 3]);
  });

  it('applies exponential backoff with the default factor of 2', async () => {
    const { sleep, delays } = recordingSleep();

    await expect(
      retry(() => {
        throw new Error('nope');
      }, base({ maxAttempts: 4, baseDelayMs: 100, sleep })),
    ).rejects.toThrow('nope');

    expect(delays).toEqual([100, 200, 400]);
  });

  it('uses a custom factor', async () => {
    const { sleep, delays } = recordingSleep();

    await expect(
      retry(() => {
        throw new Error('nope');
      }, base({ maxAttempts: 4, baseDelayMs: 10, factor: 3, sleep })),
    ).rejects.toThrow('nope');

    expect(delays).toEqual([10, 30, 90]);
  });

  it('caps each delay at maxDelayMs', async () => {
    const { sleep, delays } = recordingSleep();

    await expect(
      retry(() => {
        throw new Error('nope');
      }, base({ maxAttempts: 6, baseDelayMs: 100, maxDelayMs: 250, sleep })),
    ).rejects.toThrow('nope');

    expect(delays).toEqual([100, 200, 250, 250, 250]);
  });

  it('gives up after maxAttempts total attempts and rejects with the last error', async () => {
    const { sleep } = recordingSleep();
    const fn = vi.fn((attempt: number) => {
      throw new Error(`failure ${attempt}`);
    });

    await expect(retry(fn, base({ maxAttempts: 3, sleep }))).rejects.toThrow('failure 3');
    expect(fn).toHaveBeenCalledTimes(3);
    expect(sleep).toHaveBeenCalledTimes(2);
  });

  it('makes a single attempt with no sleep when maxAttempts is 1', async () => {
    const { sleep } = recordingSleep();
    const fn = vi.fn(() => {
      throw new Error('boom');
    });

    await expect(retry(fn, base({ maxAttempts: 1, sleep }))).rejects.toThrow('boom');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('stops immediately when shouldRetry returns false and rejects with that error', async () => {
    const { sleep } = recordingSleep();
    const fatal = new Error('fatal');
    const fn = vi.fn(() => {
      throw fatal;
    });

    await expect(
      retry(fn, base({ sleep, shouldRetry: () => false })),
    ).rejects.toBe(fatal);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('passes the error and attempt number to shouldRetry', async () => {
    const { sleep } = recordingSleep();
    const errors = [new Error('a'), new Error('b')];
    const shouldRetry = vi.fn(() => true);
    let call = 0;

    await retry(() => {
      const err = errors[call++];
      if (err) throw err;
      return 'done';
    }, base({ sleep, shouldRetry }));

    expect(shouldRetry).toHaveBeenNthCalledWith(1, errors[0], 1);
    expect(shouldRetry).toHaveBeenNthCalledWith(2, errors[1], 2);
  });

  it('retries only while shouldRetry allows it', async () => {
    const { sleep } = recordingSleep();
    const transient = new Error('transient');
    const permanent = new Error('permanent');
    const fn = vi.fn((attempt: number) => {
      throw attempt < 2 ? transient : permanent;
    });

    await expect(
      retry(fn, base({ sleep, shouldRetry: (e) => e === transient })),
    ).rejects.toBe(permanent);
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('retries when fn throws synchronously', async () => {
    const { sleep } = recordingSleep();

    const result = await retry((attempt) => {
      if (attempt === 1) throw new Error('sync');
      return 'recovered';
    }, base({ sleep }));

    expect(result).toBe('recovered');
  });

  it('accepts a fn that returns a plain value', async () => {
    const { sleep } = recordingSleep();
    await expect(retry(() => 42, base({ sleep }))).resolves.toBe(42);
  });

  it('uses the default setTimeout sleep when none is given', async () => {
    const fn = vi.fn((attempt: number) => {
      if (attempt < 2) throw new Error('retry me');
      return 'ok';
    });

    await expect(
      retry(fn, { maxAttempts: 2, baseDelayMs: 0, maxDelayMs: 0 }),
    ).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledTimes(2);
  });

  describe('option validation', () => {
    const invalid: [string, Partial<RetryOptions>][] = [
      ['maxAttempts 0', { maxAttempts: 0 }],
      ['maxAttempts negative', { maxAttempts: -1 }],
      ['maxAttempts fractional', { maxAttempts: 1.5 }],
      ['maxAttempts NaN', { maxAttempts: NaN }],
      ['baseDelayMs negative', { baseDelayMs: -1 }],
      ['baseDelayMs Infinity', { baseDelayMs: Infinity }],
      ['baseDelayMs NaN', { baseDelayMs: NaN }],
      ['maxDelayMs negative', { maxDelayMs: -5 }],
      ['maxDelayMs NaN', { maxDelayMs: NaN }],
      ['factor below 1', { factor: 0.5 }],
      ['factor NaN', { factor: NaN }],
    ];

    it.each(invalid)('rejects with RangeError for %s without calling fn', async (_name, overrides) => {
      const { sleep } = recordingSleep();
      const fn = vi.fn(() => 'never');

      await expect(retry(fn, base({ sleep, ...overrides }))).rejects.toBeInstanceOf(RangeError);
      expect(fn).not.toHaveBeenCalled();
      expect(sleep).not.toHaveBeenCalled();
    });
  });
});
