import { describe, expect, it, vi } from 'vitest';
import { retry } from '../src/index';

const noSleep = async (_ms: number): Promise<void> => {};

describe('retry', () => {
  it('resolves with the first successful value and passes attempt numbers', async () => {
    const fn = vi.fn(async (attempt: number) => {
      if (attempt < 3) throw new Error(`fail ${attempt}`);
      return `ok ${attempt}`;
    });
    const result = await retry(fn, { maxAttempts: 5, baseDelayMs: 1, maxDelayMs: 10, sleep: noSleep });
    expect(result).toBe('ok 3');
    expect(fn.mock.calls.map((c) => c[0])).toEqual([1, 2, 3]);
  });

  it('accepts synchronous return values', async () => {
    await expect(retry(() => 42, { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0 })).resolves.toBe(42);
  });

  it('treats synchronous throws as failed attempts', async () => {
    const fn = vi.fn((attempt: number) => {
      if (attempt === 1) throw new Error('sync');
      return 'done';
    });
    await expect(retry(fn, { maxAttempts: 2, baseDelayMs: 0, maxDelayMs: 0, sleep: noSleep })).resolves.toBe('done');
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('rejects with the last error after maxAttempts and does not sleep after the last attempt', async () => {
    const sleep = vi.fn(noSleep);
    const fn = vi.fn(async (attempt: number) => {
      throw new Error(`boom ${attempt}`);
    });
    await expect(
      retry(fn, { maxAttempts: 3, baseDelayMs: 100, maxDelayMs: 10_000, sleep }),
    ).rejects.toThrow('boom 3');
    expect(fn).toHaveBeenCalledTimes(3);
    expect(sleep).toHaveBeenCalledTimes(2);
  });

  it('uses exponential delays capped at maxDelayMs', async () => {
    const sleep = vi.fn(noSleep);
    const fn = async (): Promise<never> => {
      throw new Error('x');
    };
    await expect(
      retry(fn, { maxAttempts: 6, baseDelayMs: 100, maxDelayMs: 500, sleep }),
    ).rejects.toThrow('x');
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 200, 400, 500, 500]);
  });

  it('honours a custom factor', async () => {
    const sleep = vi.fn(noSleep);
    await expect(
      retry(async () => { throw new Error('x'); }, { maxAttempts: 4, baseDelayMs: 10, maxDelayMs: 1000, factor: 3, sleep }),
    ).rejects.toThrow('x');
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([10, 30, 90]);
  });

  it('stops immediately when shouldRetry returns false and rejects with that error', async () => {
    const sleep = vi.fn(noSleep);
    const fatal = new Error('fatal');
    const fn = vi.fn(async () => {
      throw fatal;
    });
    const shouldRetry = vi.fn(() => false);
    await expect(
      retry(fn, { maxAttempts: 5, baseDelayMs: 1, maxDelayMs: 10, shouldRetry, sleep }),
    ).rejects.toBe(fatal);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(shouldRetry).toHaveBeenCalledWith(fatal, 1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('passes the failing attempt number to shouldRetry', async () => {
    const shouldRetry = vi.fn((_e: unknown, attempt: number) => attempt < 2);
    const fn = async (): Promise<never> => {
      throw new Error('x');
    };
    await expect(
      retry(fn, { maxAttempts: 5, baseDelayMs: 0, maxDelayMs: 0, shouldRetry, sleep: noSleep }),
    ).rejects.toThrow('x');
    expect(shouldRetry.mock.calls.map((c) => c[1])).toEqual([1, 2]);
  });

  it('uses setTimeout by default', async () => {
    vi.useFakeTimers();
    try {
      const fn = vi.fn(async (attempt: number) => {
        if (attempt === 1) throw new Error('first');
        return 'ok';
      });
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
    const bad: Array<[string, Parameters<typeof retry>[1]]> = [
      ['maxAttempts 0', { maxAttempts: 0, baseDelayMs: 1, maxDelayMs: 1 }],
      ['maxAttempts 1.5', { maxAttempts: 1.5, baseDelayMs: 1, maxDelayMs: 1 }],
      ['maxAttempts NaN', { maxAttempts: NaN, baseDelayMs: 1, maxDelayMs: 1 }],
      ['maxAttempts Infinity', { maxAttempts: Infinity, baseDelayMs: 1, maxDelayMs: 1 }],
      ['baseDelayMs negative', { maxAttempts: 2, baseDelayMs: -1, maxDelayMs: 1 }],
      ['baseDelayMs Infinity', { maxAttempts: 2, baseDelayMs: Infinity, maxDelayMs: 1 }],
      ['maxDelayMs negative', { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: -1 }],
      ['maxDelayMs NaN', { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: NaN }],
      ['factor 0.5', { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: 1, factor: 0.5 }],
      ['factor Infinity', { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: 1, factor: Infinity }],
    ];

    it.each(bad)('rejects with RangeError and never calls fn: %s', async (_name, options) => {
      const fn = vi.fn(async () => 'x');
      await expect(retry(fn, { ...options, sleep: noSleep })).rejects.toBeInstanceOf(RangeError);
      expect(fn).not.toHaveBeenCalled();
    });

    it('accepts boundary values', async () => {
      const fn = vi.fn(async () => 'ok');
      await expect(
        retry(fn, { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0, factor: 1 }),
      ).resolves.toBe('ok');
      expect(fn).toHaveBeenCalledTimes(1);
    });
  });
});
