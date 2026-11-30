import { describe, it, expect, vi } from 'vitest';
import { retry } from '../src/index';

const noSleep = async (_ms: number) => {};

describe('retry: attempts and success (rules 1-2)', () => {
  it('resolves with the value of the first successful attempt and passes attempt numbers starting at 1', async () => {
    const fn = vi.fn(async (attempt: number) => {
      if (attempt < 3) throw new Error(`fail ${attempt}`);
      return `ok on ${attempt}`;
    });

    const result = await retry(fn, { maxAttempts: 5, baseDelayMs: 1, maxDelayMs: 10, sleep: noSleep });

    expect(result).toBe('ok on 3');
    expect(fn.mock.calls.map((c) => c[0])).toEqual([1, 2, 3]);
  });

  it('treats a synchronous throw as a failed attempt', async () => {
    const fn = vi.fn((attempt: number) => {
      if (attempt === 1) throw new Error('sync boom');
      return 42;
    });

    await expect(retry(fn, { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: 10, sleep: noSleep })).resolves.toBe(42);
    expect(fn).toHaveBeenCalledTimes(2);
  });
});

describe('retry: limits and rejection (rules 3 and 6)', () => {
  it('makes at most maxAttempts attempts, counting the first, then rejects with the last error', async () => {
    const fn = vi.fn(async (attempt: number) => {
      throw new Error(`fail ${attempt}`);
    });

    await expect(retry(fn, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 10, sleep: noSleep })).rejects.toThrow('fail 3');
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it('does not wait after the last failed attempt', async () => {
    const sleep = vi.fn(noSleep);
    const fn = vi.fn(async () => {
      throw new Error('always');
    });

    await expect(retry(fn, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 10, sleep })).rejects.toThrow('always');
    expect(sleep).toHaveBeenCalledTimes(2);
  });

  it('stops without retrying when shouldRetry returns false, passing the error and attempt number', async () => {
    const fatal = new Error('fatal');
    const shouldRetry = vi.fn((error: unknown) => error !== fatal);
    const fn = vi.fn(async (attempt: number) => {
      if (attempt === 1) throw new Error('transient');
      throw fatal;
    });

    await expect(
      retry(fn, { maxAttempts: 5, baseDelayMs: 1, maxDelayMs: 10, sleep: noSleep, shouldRetry }),
    ).rejects.toBe(fatal);
    expect(fn).toHaveBeenCalledTimes(2);
    expect(shouldRetry).toHaveBeenNthCalledWith(1, expect.objectContaining({ message: 'transient' }), 1);
    expect(shouldRetry).toHaveBeenNthCalledWith(2, fatal, 2);
  });
});

describe('retry: option validation (rule 7)', () => {
  const valid = { maxAttempts: 3, baseDelayMs: 100, maxDelayMs: 1000, sleep: noSleep };

  it.each([
    ['maxAttempts is 0', { maxAttempts: 0 }],
    ['maxAttempts is negative', { maxAttempts: -2 }],
    ['maxAttempts is not an integer', { maxAttempts: 1.5 }],
    ['maxAttempts is NaN', { maxAttempts: Number.NaN }],
    ['maxAttempts is Infinity', { maxAttempts: Number.POSITIVE_INFINITY }],
    ['baseDelayMs is negative', { baseDelayMs: -1 }],
    ['baseDelayMs is NaN', { baseDelayMs: Number.NaN }],
    ['baseDelayMs is Infinity', { baseDelayMs: Number.POSITIVE_INFINITY }],
    ['maxDelayMs is negative', { maxDelayMs: -1 }],
    ['maxDelayMs is Infinity', { maxDelayMs: Number.POSITIVE_INFINITY }],
    ['factor is less than 1', { factor: 0.5 }],
    ['factor is NaN', { factor: Number.NaN }],
    ['factor is Infinity', { factor: Number.POSITIVE_INFINITY }],
  ])('rejects with RangeError and never calls fn when %s', async (_label, override) => {
    const fn = vi.fn(async () => 'value');

    await expect(retry(fn, { ...valid, ...override })).rejects.toBeInstanceOf(RangeError);
    expect(fn).not.toHaveBeenCalled();
  });

  it('accepts boundary values: one attempt, zero delays, factor of exactly 1', async () => {
    const fn = vi.fn(async () => 'value');

    await expect(
      retry(fn, { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0, factor: 1, sleep: noSleep }),
    ).resolves.toBe('value');
    expect(fn).toHaveBeenCalledTimes(1);
  });
});

describe('retry: backoff delays (rules 4 and 5)', () => {
  const alwaysFail = async () => {
    throw new Error('nope');
  };

  it('waits baseDelayMs * 2^(n-1) by default, passing each delay to options.sleep', async () => {
    const sleep = vi.fn(noSleep);

    await expect(retry(alwaysFail, { maxAttempts: 4, baseDelayMs: 100, maxDelayMs: 10_000, sleep })).rejects.toThrow('nope');
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 200, 400]);
  });

  it('caps each delay at maxDelayMs', async () => {
    const sleep = vi.fn(noSleep);

    await expect(retry(alwaysFail, { maxAttempts: 5, baseDelayMs: 100, maxDelayMs: 250, sleep })).rejects.toThrow('nope');
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 200, 250, 250]);
  });

  it('uses a custom factor when given', async () => {
    const sleep = vi.fn(noSleep);

    await expect(
      retry(alwaysFail, { maxAttempts: 4, baseDelayMs: 100, maxDelayMs: 10_000, factor: 3, sleep }),
    ).rejects.toThrow('nope');
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 300, 900]);
  });

  it('falls back to setTimeout when no sleep is given', async () => {
    vi.useFakeTimers();
    try {
      let resolved = false;
      const promise = retry(
        (attempt) => {
          if (attempt === 1) throw new Error('first');
          return 'done';
        },
        { maxAttempts: 2, baseDelayMs: 500, maxDelayMs: 1000 },
      ).then((v) => {
        resolved = true;
        return v;
      });

      await vi.advanceTimersByTimeAsync(499);
      expect(resolved).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      await expect(promise).resolves.toBe('done');
    } finally {
      vi.useRealTimers();
    }
  });
});
