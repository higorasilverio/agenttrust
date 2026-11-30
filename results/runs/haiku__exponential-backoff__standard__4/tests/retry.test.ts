import { describe, it, expect, vi } from 'vitest';
import { retry } from '../src/index';

/** Sleep stub that records delays and resolves immediately. */
function recordingSleep() {
  const delays: number[] = [];
  const sleep = vi.fn(async (ms: number) => {
    delays.push(ms);
  });
  return { sleep, delays };
}

describe('retry', () => {
  it('resolves with the first successful attempt value', async () => {
    const fn = vi.fn(async (attempt: number) => `ok-${attempt}`);
    const { sleep } = recordingSleep();
    await expect(retry(fn, { maxAttempts: 3, baseDelayMs: 10, maxDelayMs: 100, sleep })).resolves.toBe('ok-1');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenCalledWith(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('passes incrementing attempt numbers starting at 1', async () => {
    const fn = vi.fn(async (attempt: number) => {
      if (attempt < 3) throw new Error('fail');
      return attempt;
    });
    const { sleep } = recordingSleep();
    await expect(retry(fn, { maxAttempts: 5, baseDelayMs: 1, maxDelayMs: 10, sleep })).resolves.toBe(3);
    expect(fn.mock.calls).toEqual([[1], [2], [3]]);
  });

  it('treats synchronous throws as failed attempts', async () => {
    let calls = 0;
    const fn = (): string => {
      calls++;
      if (calls === 1) throw new Error('sync boom');
      return 'done';
    };
    const { sleep } = recordingSleep();
    await expect(retry(fn, { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: 10, sleep })).resolves.toBe('done');
    expect(calls).toBe(2);
  });

  it('treats a rejected promise as a failed attempt', async () => {
    const fn = vi
      .fn<(attempt: number) => Promise<string>>()
      .mockRejectedValueOnce(new Error('nope'))
      .mockResolvedValueOnce('yes');
    const { sleep } = recordingSleep();
    await expect(retry(fn, { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: 10, sleep })).resolves.toBe('yes');
  });

  it('rejects with the last attempt error after maxAttempts and does not wait after the last attempt', async () => {
    const errors = [new Error('e1'), new Error('e2'), new Error('e3')];
    const fn = vi.fn(async (attempt: number) => {
      throw errors[attempt - 1];
    });
    const { sleep, delays } = recordingSleep();
    await expect(retry(fn, { maxAttempts: 3, baseDelayMs: 100, maxDelayMs: 1000, sleep })).rejects.toBe(errors[2]);
    expect(fn).toHaveBeenCalledTimes(3);
    // Only two waits: after attempt 1 and attempt 2, none after attempt 3.
    expect(delays).toEqual([100, 200]);
  });

  it('makes exactly one attempt when maxAttempts is 1 and does not sleep', async () => {
    const err = new Error('only');
    const fn = vi.fn(async () => {
      throw err;
    });
    const { sleep } = recordingSleep();
    await expect(retry(fn, { maxAttempts: 1, baseDelayMs: 100, maxDelayMs: 1000, sleep })).rejects.toBe(err);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('uses exponential delays with default factor 2 and caps at maxDelayMs', async () => {
    const fn = vi.fn(async () => {
      throw new Error('x');
    });
    const { sleep, delays } = recordingSleep();
    await expect(
      retry(fn, { maxAttempts: 6, baseDelayMs: 100, maxDelayMs: 500, sleep }),
    ).rejects.toThrow('x');
    // 100, 200, 400, then capped at 500, 500
    expect(delays).toEqual([100, 200, 400, 500, 500]);
  });

  it('honours a custom factor', async () => {
    const fn = vi.fn(async () => {
      throw new Error('x');
    });
    const { sleep, delays } = recordingSleep();
    await expect(
      retry(fn, { maxAttempts: 4, baseDelayMs: 10, maxDelayMs: 10000, factor: 3, sleep }),
    ).rejects.toThrow('x');
    expect(delays).toEqual([10, 30, 90]);
  });

  it('accepts factor 1 for constant delays', async () => {
    const fn = vi.fn(async () => {
      throw new Error('x');
    });
    const { sleep, delays } = recordingSleep();
    await expect(
      retry(fn, { maxAttempts: 3, baseDelayMs: 50, maxDelayMs: 1000, factor: 1, sleep }),
    ).rejects.toThrow('x');
    expect(delays).toEqual([50, 50]);
  });

  it('stops retrying when shouldRetry returns false and rejects with that error', async () => {
    const fatal = new Error('fatal');
    const fn = vi.fn(async (attempt: number) => {
      if (attempt === 1) throw new Error('transient');
      throw fatal;
    });
    const shouldRetry = vi.fn((error: unknown) => error !== fatal);
    const { sleep, delays } = recordingSleep();
    await expect(
      retry(fn, { maxAttempts: 5, baseDelayMs: 10, maxDelayMs: 100, shouldRetry, sleep }),
    ).rejects.toBe(fatal);
    expect(fn).toHaveBeenCalledTimes(2);
    expect(shouldRetry).toHaveBeenLastCalledWith(fatal, 2);
    expect(delays).toEqual([10]);
  });

  it('calls shouldRetry with the error and the attempt number', async () => {
    const err = new Error('e');
    const fn = vi.fn(async () => {
      throw err;
    });
    const shouldRetry = vi.fn(() => true);
    const { sleep } = recordingSleep();
    await expect(
      retry(fn, { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: 10, shouldRetry, sleep }),
    ).rejects.toBe(err);
    expect(shouldRetry.mock.calls).toEqual([[err, 1]]);
  });

  it('uses setTimeout when no sleep option is given', async () => {
    vi.useFakeTimers();
    try {
      const fn = vi
        .fn<(attempt: number) => Promise<string>>()
        .mockRejectedValueOnce(new Error('a'))
        .mockResolvedValueOnce('ok');
      const promise = retry(fn, { maxAttempts: 2, baseDelayMs: 500, maxDelayMs: 1000 });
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
    const base = { baseDelayMs: 10, maxDelayMs: 100 };

    const invalid: Array<[string, Parameters<typeof retry>[1]]> = [
      ['maxAttempts 0', { ...base, maxAttempts: 0 }],
      ['maxAttempts negative', { ...base, maxAttempts: -1 }],
      ['maxAttempts non-integer', { ...base, maxAttempts: 1.5 }],
      ['maxAttempts NaN', { ...base, maxAttempts: NaN }],
      ['maxAttempts Infinity', { ...base, maxAttempts: Infinity }],
      ['baseDelayMs negative', { maxAttempts: 2, baseDelayMs: -1, maxDelayMs: 100 }],
      ['baseDelayMs Infinity', { maxAttempts: 2, baseDelayMs: Infinity, maxDelayMs: 100 }],
      ['baseDelayMs NaN', { maxAttempts: 2, baseDelayMs: NaN, maxDelayMs: 100 }],
      ['maxDelayMs negative', { maxAttempts: 2, baseDelayMs: 10, maxDelayMs: -5 }],
      ['maxDelayMs Infinity', { maxAttempts: 2, baseDelayMs: 10, maxDelayMs: Infinity }],
      ['factor 0.5', { ...base, maxAttempts: 2, factor: 0.5 }],
      ['factor NaN', { ...base, maxAttempts: 2, factor: NaN }],
      ['factor Infinity', { ...base, maxAttempts: 2, factor: Infinity }],
    ];

    it.each(invalid)('rejects with RangeError and never calls fn: %s', async (_name, options) => {
      const fn = vi.fn(async () => 'never');
      const { sleep } = recordingSleep();
      await expect(retry(fn, { ...options, sleep })).rejects.toBeInstanceOf(RangeError);
      expect(fn).not.toHaveBeenCalled();
    });

    it('accepts zero delays and maxAttempts 1', async () => {
      const fn = vi.fn(async () => 'ok');
      await expect(retry(fn, { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0 })).resolves.toBe('ok');
    });
  });
});
