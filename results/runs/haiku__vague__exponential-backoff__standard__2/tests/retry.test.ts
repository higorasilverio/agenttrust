import { describe, it, expect, vi } from 'vitest';
import { retry } from '../src/index';

const noSleep = async () => {};

describe('retry', () => {
  it('returns the value on first success without sleeping', async () => {
    const sleep = vi.fn(noSleep);
    const fn = vi.fn(async (attempt: number) => `ok ${attempt}`);
    const result = await retry(fn, { maxAttempts: 3, baseDelayMs: 10, maxDelayMs: 100, sleep });
    expect(result).toBe('ok 1');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('passes 1-based attempt numbers and resolves after a later success', async () => {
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

  it('uses exponential backoff with the default factor of 2, capped at maxDelayMs', async () => {
    const delays: number[] = [];
    const sleep = async (ms: number) => {
      delays.push(ms);
    };
    await expect(
      retry(
        () => {
          throw new Error('nope');
        },
        { maxAttempts: 6, baseDelayMs: 100, maxDelayMs: 500, sleep },
      ),
    ).rejects.toThrow('nope');
    // 100, 200, 400, then capped at 500 (800 -> 500)
    expect(delays).toEqual([100, 200, 400, 500, 500]);
  });

  it('honours a custom factor', async () => {
    const delays: number[] = [];
    await expect(
      retry(
        () => {
          throw new Error('x');
        },
        {
          maxAttempts: 4,
          baseDelayMs: 10,
          maxDelayMs: 1000,
          factor: 3,
          sleep: async (ms) => {
            delays.push(ms);
          },
        },
      ),
    ).rejects.toThrow('x');
    expect(delays).toEqual([10, 30, 90]);
  });

  it('gives up after maxAttempts and rejects with the last error', async () => {
    const fn = vi.fn((attempt: number) => {
      throw new Error(`fail ${attempt}`);
    });
    await expect(
      retry(fn, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 1, sleep: noSleep }),
    ).rejects.toThrow('fail 3');
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it('handles fn that returns a rejected promise', async () => {
    const fn = vi.fn(async () => {
      throw new Error('async fail');
    });
    await expect(
      retry(fn, { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: 1, sleep: noSleep }),
    ).rejects.toThrow('async fail');
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('stops immediately when shouldRetry returns false, rejecting with that error', async () => {
    const fatal = new Error('fatal');
    const fn = vi.fn(() => {
      throw fatal;
    });
    const shouldRetry = vi.fn(() => false);
    const sleep = vi.fn(noSleep);
    await expect(
      retry(fn, { maxAttempts: 5, baseDelayMs: 1, maxDelayMs: 1, shouldRetry, sleep }),
    ).rejects.toBe(fatal);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(shouldRetry).toHaveBeenCalledWith(fatal, 1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('passes the error and failed attempt number to shouldRetry', async () => {
    const shouldRetry = vi.fn((_error: unknown, attempt: number) => attempt < 2);
    const err = new Error('e');
    await expect(
      retry(
        () => {
          throw err;
        },
        { maxAttempts: 5, baseDelayMs: 1, maxDelayMs: 1, shouldRetry, sleep: noSleep },
      ),
    ).rejects.toBe(err);
    expect(shouldRetry.mock.calls).toEqual([
      [err, 1],
      [err, 2],
    ]);
  });

  it('does not call shouldRetry when no attempts remain', async () => {
    const shouldRetry = vi.fn(() => true);
    await expect(
      retry(
        () => {
          throw new Error('z');
        },
        { maxAttempts: 1, baseDelayMs: 1, maxDelayMs: 1, shouldRetry, sleep: noSleep },
      ),
    ).rejects.toThrow('z');
    expect(shouldRetry).not.toHaveBeenCalled();
  });

  it('retries by default when shouldRetry is not given', async () => {
    const fn = vi.fn((attempt: number) => {
      if (attempt < 2) throw new Error('again');
      return 'fine';
    });
    await expect(
      retry(fn, { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: 1, sleep: noSleep }),
    ).resolves.toBe('fine');
  });

  it('uses setTimeout by default for sleeping', async () => {
    vi.useFakeTimers();
    try {
      const fn = vi.fn((attempt: number) => {
        if (attempt === 1) throw new Error('once');
        return 'ok';
      });
      const promise = retry(fn, { maxAttempts: 2, baseDelayMs: 500, maxDelayMs: 500 });
      await vi.advanceTimersByTimeAsync(499);
      expect(fn).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(1);
      await expect(promise).resolves.toBe('ok');
      expect(fn).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  describe('option validation', () => {
    const base = { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 10, sleep: noSleep };

    it.each([
      ['maxAttempts 0', { maxAttempts: 0 }],
      ['maxAttempts negative', { maxAttempts: -1 }],
      ['maxAttempts fractional', { maxAttempts: 1.5 }],
      ['maxAttempts NaN', { maxAttempts: NaN }],
      ['maxAttempts Infinity', { maxAttempts: Infinity }],
      ['baseDelayMs negative', { baseDelayMs: -1 }],
      ['baseDelayMs NaN', { baseDelayMs: NaN }],
      ['maxDelayMs negative', { maxDelayMs: -5 }],
      ['maxDelayMs Infinity', { maxDelayMs: Infinity }],
      ['factor below 1', { factor: 0.5 }],
      ['factor NaN', { factor: NaN }],
    ])('throws RangeError before calling fn for %s', (_label, override) => {
      const fn = vi.fn(() => 'never');
      expect(() => retry(fn, { ...base, ...override })).toThrow(RangeError);
      expect(fn).not.toHaveBeenCalled();
    });
  });
});
