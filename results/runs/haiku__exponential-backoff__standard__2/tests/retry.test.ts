import { describe, it, expect, vi } from 'vitest';
import { retry } from '../src/index';

function makeSleep() {
  const calls: number[] = [];
  const sleep = vi.fn(async (ms: number) => {
    calls.push(ms);
  });
  return { sleep, calls };
}

describe('retry', () => {
  it('resolves with the first successful attempt value and passes attempt numbers', async () => {
    const fn = vi.fn(async (attempt: number) => {
      if (attempt < 3) throw new Error(`fail ${attempt}`);
      return `ok-${attempt}`;
    });
    const { sleep } = makeSleep();

    const result = await retry(fn, { maxAttempts: 5, baseDelayMs: 10, maxDelayMs: 1000, sleep });

    expect(result).toBe('ok-3');
    expect(fn.mock.calls.map((c) => c[0])).toEqual([1, 2, 3]);
  });

  it('accepts a synchronous return value', async () => {
    await expect(
      retry(() => 42, { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0 }),
    ).resolves.toBe(42);
  });

  it('treats a synchronous throw as a failed attempt', async () => {
    const fn = vi.fn((attempt: number) => {
      if (attempt === 1) throw new Error('sync');
      return 'done';
    });
    const { sleep } = makeSleep();

    await expect(
      retry(fn, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 10, sleep }),
    ).resolves.toBe('done');
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('rejects with the last attempt error after maxAttempts and does not sleep after the last attempt', async () => {
    const errors = [new Error('e1'), new Error('e2'), new Error('e3')];
    const fn = vi.fn(async (attempt: number) => {
      throw errors[attempt - 1];
    });
    const { sleep, calls } = makeSleep();

    await expect(
      retry(fn, { maxAttempts: 3, baseDelayMs: 100, maxDelayMs: 10000, sleep }),
    ).rejects.toBe(errors[2]);

    expect(fn).toHaveBeenCalledTimes(3);
    // Sleeps only between attempts: after attempt 1 and attempt 2.
    expect(calls).toEqual([100, 200]);
  });

  it('uses exponential delays capped at maxDelayMs (100, 200, 400, 500, ...)', async () => {
    const fn = vi.fn(async () => {
      throw new Error('nope');
    });
    const { sleep, calls } = makeSleep();

    await expect(
      retry(fn, { maxAttempts: 6, baseDelayMs: 100, maxDelayMs: 500, sleep }),
    ).rejects.toThrow('nope');

    expect(calls).toEqual([100, 200, 400, 500, 500]);
  });

  it('honors a custom factor', async () => {
    const fn = vi.fn(async () => {
      throw new Error('x');
    });
    const { sleep, calls } = makeSleep();

    await expect(
      retry(fn, { maxAttempts: 4, baseDelayMs: 10, maxDelayMs: 10000, factor: 3, sleep }),
    ).rejects.toThrow('x');

    expect(calls).toEqual([10, 30, 90]);
  });

  it('does not retry when shouldRetry returns false and rejects with that error', async () => {
    const fatal = new Error('fatal');
    const fn = vi.fn(async () => {
      throw fatal;
    });
    const shouldRetry = vi.fn(() => false);
    const { sleep } = makeSleep();

    await expect(
      retry(fn, { maxAttempts: 5, baseDelayMs: 1, maxDelayMs: 10, shouldRetry, sleep }),
    ).rejects.toBe(fatal);

    expect(fn).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
    expect(shouldRetry).toHaveBeenCalledWith(fatal, 1);
  });

  it('passes the error and attempt number to shouldRetry', async () => {
    const errors = [new Error('a'), new Error('b')];
    const fn = vi.fn(async (attempt: number) => {
      throw errors[attempt - 1];
    });
    const shouldRetry = vi.fn(() => true);
    const { sleep } = makeSleep();

    await expect(
      retry(fn, { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: 10, shouldRetry, sleep }),
    ).rejects.toBe(errors[1]);

    expect(shouldRetry.mock.calls).toEqual([
      [errors[0], 1],
    ]);
  });

  it('uses setTimeout when no sleep is provided', async () => {
    vi.useFakeTimers();
    try {
      const fn = vi.fn(async (attempt: number) => {
        if (attempt === 1) throw new Error('first');
        return 'fine';
      });
      const promise = retry(fn, { maxAttempts: 2, baseDelayMs: 500, maxDelayMs: 1000 });

      await vi.advanceTimersByTimeAsync(499);
      expect(fn).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(1);

      await expect(promise).resolves.toBe('fine');
      expect(fn).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('defaults to a single attempt with no retries when maxAttempts is 1', async () => {
    const fn = vi.fn(async () => {
      throw new Error('once');
    });
    const { sleep } = makeSleep();

    await expect(
      retry(fn, { maxAttempts: 1, baseDelayMs: 1, maxDelayMs: 1, sleep }),
    ).rejects.toThrow('once');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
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
      const { sleep } = makeSleep();

      await expect(retry(fn, { ...options, sleep })).rejects.toBeInstanceOf(RangeError);
      expect(fn).not.toHaveBeenCalled();
    });

    it('accepts zero delays and factor exactly 1', async () => {
      const fn = vi.fn(async (attempt: number) => {
        if (attempt < 2) throw new Error('retry me');
        return 'ok';
      });
      const { sleep, calls } = makeSleep();

      await expect(
        retry(fn, { maxAttempts: 2, baseDelayMs: 0, maxDelayMs: 0, factor: 1, sleep }),
      ).resolves.toBe('ok');
      expect(calls).toEqual([0]);
    });
  });
});
