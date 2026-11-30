import { describe, it, expect, vi } from 'vitest';
import { retry } from '../src/index';

const noSleep = async (_ms: number) => {};

describe('rule 1: calls fn(attempt) starting at 1 and resolves with first success', () => {
  it('resolves with the value of the first successful attempt', async () => {
    const fn = vi.fn(async (attempt: number) => {
      if (attempt < 3) throw new Error('boom');
      return `ok-${attempt}`;
    });

    const result = await retry(fn, { maxAttempts: 5, baseDelayMs: 1, maxDelayMs: 10, sleep: noSleep });

    expect(result).toBe('ok-3');
    expect(fn.mock.calls.map((c) => c[0])).toEqual([1, 2, 3]);
  });

  it('does not call fn again after success', async () => {
    const fn = vi.fn(async () => 'first');

    await expect(retry(fn, { maxAttempts: 5, baseDelayMs: 1, maxDelayMs: 10, sleep: noSleep })).resolves.toBe('first');
    expect(fn).toHaveBeenCalledTimes(1);
  });
});

describe('rule 2: a rejected promise or synchronous throw is a failed attempt', () => {
  it('treats a synchronous throw as a failure and retries', async () => {
    const fn = vi.fn((attempt: number) => {
      if (attempt === 1) throw new Error('sync');
      return 'recovered';
    });

    await expect(retry(fn, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 10, sleep: noSleep })).resolves.toBe('recovered');
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('treats a rejected promise as a failure and retries', async () => {
    const fn = vi.fn(async (attempt: number) => {
      if (attempt === 1) throw new Error('async');
      return 'recovered';
    });

    await expect(retry(fn, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 10, sleep: noSleep })).resolves.toBe('recovered');
    expect(fn).toHaveBeenCalledTimes(2);
  });
});

describe('rule 3: retry only while attempts remain and shouldRetry allows it', () => {
  it('makes at most maxAttempts attempts (first attempt counts)', async () => {
    const err = new Error('always');
    const fn = vi.fn(async (attempt: number) => {
      // Guard: a never-settling promise after 20 calls stops the loop if the bound is missing.
      if (attempt > 20) return new Promise<never>(() => {});
      throw err;
    });

    await expect(retry(fn, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 10, sleep: noSleep })).rejects.toBe(err);
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it('stops immediately when shouldRetry returns false', async () => {
    const err = new Error('fatal');
    const fn = vi.fn(async (attempt: number) => {
      if (attempt > 20) return new Promise<never>(() => {});
      throw err;
    });
    const shouldRetry = vi.fn(() => false);

    await expect(
      retry(fn, { maxAttempts: 5, baseDelayMs: 1, maxDelayMs: 10, sleep: noSleep, shouldRetry }),
    ).rejects.toBe(err);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('passes the error and the failed attempt number to shouldRetry', async () => {
    const err = new Error('e');
    const fn = vi.fn(async (attempt: number) => {
      if (attempt > 20) return new Promise<never>(() => {});
      throw err;
    });
    const shouldRetry = vi.fn((_error: unknown, _attempt: number) => true);

    await expect(
      retry(fn, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 10, sleep: noSleep, shouldRetry }),
    ).rejects.toBe(err);
    expect(shouldRetry.mock.calls).toEqual([
      [err, 1],
      [err, 2],
    ]);
  });
});

const alwaysFail = async (attempt: number): Promise<never> => {
  if (attempt > 20) return new Promise<never>(() => {});
  throw new Error(`fail ${attempt}`);
};

describe('rule 4: delay after failed attempt n is min(maxDelayMs, baseDelayMs * factor^(n-1))', () => {
  it('doubles the delay by default (100, 200, 400, 800)', async () => {
    const sleep = vi.fn(async (_ms: number) => {});

    await expect(
      retry(alwaysFail, { maxAttempts: 5, baseDelayMs: 100, maxDelayMs: 10_000, sleep }),
    ).rejects.toThrow('fail 5');
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 200, 400, 800]);
  });

  it('caps every delay at maxDelayMs', async () => {
    const sleep = vi.fn(async (_ms: number) => {});

    await expect(
      retry(alwaysFail, { maxAttempts: 5, baseDelayMs: 100, maxDelayMs: 300, sleep }),
    ).rejects.toThrow('fail 5');
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 200, 300, 300]);
  });

  it('uses a custom factor when given', async () => {
    const sleep = vi.fn(async (_ms: number) => {});

    await expect(
      retry(alwaysFail, { maxAttempts: 4, baseDelayMs: 100, maxDelayMs: 10_000, factor: 3, sleep }),
    ).rejects.toThrow('fail 4');
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 300, 900]);
  });
});

describe('rule 6: when no retry happens, reject with the last error and do not wait after it', () => {
  it('rejects with the error of the last attempt and sleeps only between attempts', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const fn = vi.fn(async (attempt: number) => {
      throw new Error(`attempt ${attempt}`);
    });

    await expect(retry(fn, { maxAttempts: 3, baseDelayMs: 10, maxDelayMs: 1000, sleep })).rejects.toThrow('attempt 3');
    expect(fn).toHaveBeenCalledTimes(3);
    expect(sleep).toHaveBeenCalledTimes(2);
  });

  it('does not wait when shouldRetry stops the retry', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const fn = vi.fn(async () => {
      throw new Error('stop');
    });

    await expect(
      retry(fn, { maxAttempts: 5, baseDelayMs: 10, maxDelayMs: 1000, sleep, shouldRetry: () => false }),
    ).rejects.toThrow('stop');
    expect(sleep).not.toHaveBeenCalled();
  });
});

describe('rule 7: invalid options reject with RangeError before the first attempt', () => {
  const valid = { maxAttempts: 3, baseDelayMs: 100, maxDelayMs: 1000, sleep: async (_ms: number) => {} };

  it.each([
    ['maxAttempts 0', { maxAttempts: 0 }],
    ['maxAttempts -1', { maxAttempts: -1 }],
    ['maxAttempts 1.5', { maxAttempts: 1.5 }],
    ['maxAttempts NaN', { maxAttempts: NaN }],
    ['maxAttempts Infinity', { maxAttempts: Infinity }],
    ['baseDelayMs -1', { baseDelayMs: -1 }],
    ['baseDelayMs NaN', { baseDelayMs: NaN }],
    ['baseDelayMs Infinity', { baseDelayMs: Infinity }],
    ['maxDelayMs -1', { maxDelayMs: -1 }],
    ['maxDelayMs Infinity', { maxDelayMs: Infinity }],
    ['factor 0.5', { factor: 0.5 }],
    ['factor 0', { factor: 0 }],
    ['factor NaN', { factor: NaN }],
    ['factor Infinity', { factor: Infinity }],
  ])('rejects with RangeError when %s and never calls fn', async (_label, override) => {
    const fn = vi.fn(async () => 'should not run');

    await expect(retry(fn, { ...valid, ...override })).rejects.toBeInstanceOf(RangeError);
    expect(fn).not.toHaveBeenCalled();
  });

  it('accepts boundary values: maxAttempts 1, zero delays, factor 1', async () => {
    const fn = vi.fn(async () => 'ok');

    await expect(
      retry(fn, { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0, factor: 1, sleep: async () => {} }),
    ).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledTimes(1);
  });
});

describe('rule 5: waits via options.sleep, otherwise setTimeout', () => {
  it('uses setTimeout when no sleep option is given', async () => {
    vi.useFakeTimers();
    try {
      const fn = vi.fn(async (attempt: number) => {
        if (attempt === 1) throw new Error('once');
        return 'done';
      });

      const promise = retry(fn, { maxAttempts: 3, baseDelayMs: 100, maxDelayMs: 1000 });

      await vi.advanceTimersByTimeAsync(99);
      expect(fn).toHaveBeenCalledTimes(1);

      await vi.advanceTimersByTimeAsync(1);
      await expect(promise).resolves.toBe('done');
      expect(fn).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });
});
