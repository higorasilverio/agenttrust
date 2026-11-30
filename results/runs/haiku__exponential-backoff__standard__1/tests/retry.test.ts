import { describe, it, expect, vi } from 'vitest';
import { retry } from '../src/index';

const noSleep = async (_ms: number) => {};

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

  it('accepts synchronous return values and synchronous throws', async () => {
    const fn = vi.fn((attempt: number) => {
      if (attempt === 1) throw new Error('sync throw');
      return 42;
    });
    await expect(retry(fn, { maxAttempts: 3, baseDelayMs: 0, maxDelayMs: 0, sleep: noSleep })).resolves.toBe(42);
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('rejects with the last error after maxAttempts and does not sleep after the last attempt', async () => {
    const sleep = vi.fn(noSleep);
    const fn = vi.fn(async (attempt: number) => {
      throw new Error(`boom ${attempt}`);
    });
    await expect(retry(fn, { maxAttempts: 3, baseDelayMs: 100, maxDelayMs: 1000, sleep })).rejects.toThrow('boom 3');
    expect(fn).toHaveBeenCalledTimes(3);
    expect(sleep).toHaveBeenCalledTimes(2);
  });

  it('maxAttempts of 1 makes a single attempt with no sleep', async () => {
    const sleep = vi.fn(noSleep);
    const fn = vi.fn(async () => {
      throw new Error('only');
    });
    await expect(retry(fn, { maxAttempts: 1, baseDelayMs: 100, maxDelayMs: 1000, sleep })).rejects.toThrow('only');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('computes exponential delays capped at maxDelayMs', async () => {
    const sleep = vi.fn(noSleep);
    const fn = vi.fn(async () => {
      throw new Error('x');
    });
    await expect(retry(fn, { maxAttempts: 6, baseDelayMs: 100, maxDelayMs: 500, sleep })).rejects.toThrow('x');
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 200, 400, 500, 500]);
  });

  it('uses a custom factor', async () => {
    const sleep = vi.fn(noSleep);
    const fn = vi.fn(async () => {
      throw new Error('x');
    });
    await expect(
      retry(fn, { maxAttempts: 4, baseDelayMs: 10, maxDelayMs: 10000, factor: 3, sleep }),
    ).rejects.toThrow('x');
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([10, 30, 90]);
  });

  it('stops retrying when shouldRetry returns false, receiving the error and attempt', async () => {
    const sleep = vi.fn(noSleep);
    const shouldRetry = vi.fn((error: unknown, attempt: number) => attempt < 2 && (error as Error).message !== 'fatal');
    const fn = vi.fn(async (attempt: number) => {
      throw new Error(attempt === 1 ? 'transient' : 'fatal');
    });
    await expect(retry(fn, { maxAttempts: 5, baseDelayMs: 1, maxDelayMs: 10, shouldRetry, sleep })).rejects.toThrow(
      'fatal',
    );
    expect(fn).toHaveBeenCalledTimes(2);
    expect(shouldRetry).toHaveBeenCalledWith(expect.objectContaining({ message: 'transient' }), 1);
    expect(shouldRetry).toHaveBeenCalledWith(expect.objectContaining({ message: 'fatal' }), 2);
    expect(sleep).toHaveBeenCalledTimes(1);
  });

  it('does not call shouldRetry once attempts are exhausted', async () => {
    const shouldRetry = vi.fn(() => true);
    const fn = vi.fn(async () => {
      throw new Error('x');
    });
    await expect(
      retry(fn, { maxAttempts: 2, baseDelayMs: 0, maxDelayMs: 0, shouldRetry, sleep: noSleep }),
    ).rejects.toThrow('x');
    expect(shouldRetry).toHaveBeenCalledTimes(1);
  });

  it('uses setTimeout by default for waiting', async () => {
    vi.useFakeTimers();
    try {
      const fn = vi.fn(async (attempt: number) => {
        if (attempt < 2) throw new Error('retry me');
        return 'done';
      });
      const promise = retry(fn, { maxAttempts: 3, baseDelayMs: 500, maxDelayMs: 1000 });
      await vi.advanceTimersByTimeAsync(499);
      expect(fn).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(1);
      await expect(promise).resolves.toBe('done');
      expect(fn).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('a zero base delay produces zero waits', async () => {
    const sleep = vi.fn(noSleep);
    const fn = vi.fn(async () => {
      throw new Error('x');
    });
    await expect(retry(fn, { maxAttempts: 3, baseDelayMs: 0, maxDelayMs: 0, sleep })).rejects.toThrow('x');
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([0, 0]);
  });

  describe('option validation', () => {
    const invalidCases: Array<[string, Parameters<typeof retry>[1]]> = [
      ['maxAttempts 0', { maxAttempts: 0, baseDelayMs: 1, maxDelayMs: 1 }],
      ['maxAttempts negative', { maxAttempts: -1, baseDelayMs: 1, maxDelayMs: 1 }],
      ['maxAttempts non-integer', { maxAttempts: 1.5, baseDelayMs: 1, maxDelayMs: 1 }],
      ['maxAttempts NaN', { maxAttempts: NaN, baseDelayMs: 1, maxDelayMs: 1 }],
      ['maxAttempts Infinity', { maxAttempts: Infinity, baseDelayMs: 1, maxDelayMs: 1 }],
      ['baseDelayMs negative', { maxAttempts: 2, baseDelayMs: -1, maxDelayMs: 1 }],
      ['baseDelayMs Infinity', { maxAttempts: 2, baseDelayMs: Infinity, maxDelayMs: 1 }],
      ['baseDelayMs NaN', { maxAttempts: 2, baseDelayMs: NaN, maxDelayMs: 1 }],
      ['maxDelayMs negative', { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: -5 }],
      ['maxDelayMs Infinity', { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: Infinity }],
      ['factor less than 1', { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: 1, factor: 0.5 }],
      ['factor Infinity', { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: 1, factor: Infinity }],
      ['factor NaN', { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: 1, factor: NaN }],
    ];

    for (const [name, options] of invalidCases) {
      it(`rejects with RangeError without calling fn: ${name}`, async () => {
        const fn = vi.fn(async () => 'never');
        await expect(retry(fn, { ...options, sleep: noSleep })).rejects.toBeInstanceOf(RangeError);
        expect(fn).not.toHaveBeenCalled();
      });
    }

    it('accepts factor of exactly 1 and zero delays', async () => {
      const fn = vi.fn(async (attempt: number) => {
        if (attempt < 2) throw new Error('x');
        return 'ok';
      });
      await expect(
        retry(fn, { maxAttempts: 2, baseDelayMs: 0, maxDelayMs: 0, factor: 1, sleep: noSleep }),
      ).resolves.toBe('ok');
    });
  });
});
