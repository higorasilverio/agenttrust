import { describe, it, expect, vi } from 'vitest';
import { retry } from '../src/index';

const noSleep = (_ms: number): Promise<void> => Promise.resolve();

describe('retry', () => {
  it('returns the value on first success without sleeping', async () => {
    const fn = vi.fn(async () => 'ok');
    const sleep = vi.fn(noSleep);
    const result = await retry(fn, { maxAttempts: 3, baseDelayMs: 10, maxDelayMs: 100, sleep });
    expect(result).toBe('ok');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenCalledWith(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('passes attempt numbers starting at 1', async () => {
    const seen: number[] = [];
    const result = await retry(
      (attempt) => {
        seen.push(attempt);
        if (attempt < 3) throw new Error('fail');
        return attempt;
      },
      { maxAttempts: 5, baseDelayMs: 1, maxDelayMs: 1, sleep: noSleep },
    );
    expect(result).toBe(3);
    expect(seen).toEqual([1, 2, 3]);
  });

  it('supports synchronous functions and synchronous throws', async () => {
    let calls = 0;
    const result = await retry(
      () => {
        calls++;
        if (calls === 1) throw new Error('boom');
        return 42;
      },
      { maxAttempts: 2, baseDelayMs: 0, maxDelayMs: 0, sleep: noSleep },
    );
    expect(result).toBe(42);
    expect(calls).toBe(2);
  });

  it('uses exponential backoff with the default factor of 2', async () => {
    const sleep = vi.fn(noSleep);
    await expect(
      retry(
        () => {
          throw new Error('always');
        },
        { maxAttempts: 5, baseDelayMs: 100, maxDelayMs: 10_000, sleep },
      ),
    ).rejects.toThrow('always');
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 200, 400, 800]);
  });

  it('uses a custom factor', async () => {
    const sleep = vi.fn(noSleep);
    await expect(
      retry(
        () => {
          throw new Error('always');
        },
        { maxAttempts: 4, baseDelayMs: 10, maxDelayMs: 1000, factor: 3, sleep },
      ),
    ).rejects.toThrow('always');
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([10, 30, 90]);
  });

  it('caps delays at maxDelayMs', async () => {
    const sleep = vi.fn(noSleep);
    await expect(
      retry(
        () => {
          throw new Error('always');
        },
        { maxAttempts: 6, baseDelayMs: 100, maxDelayMs: 250, sleep },
      ),
    ).rejects.toThrow('always');
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 200, 250, 250, 250]);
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

  it('with maxAttempts 1 calls fn once and does not sleep', async () => {
    const fn = vi.fn(() => {
      throw new Error('nope');
    });
    const sleep = vi.fn(noSleep);
    await expect(retry(fn, { maxAttempts: 1, baseDelayMs: 1, maxDelayMs: 1, sleep })).rejects.toThrow('nope');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('stops immediately when shouldRetry returns false and rejects with that error', async () => {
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

  it('passes the error and attempt to shouldRetry and retries while it returns true', async () => {
    const shouldRetry = vi.fn((error: unknown, attempt: number) => {
      return error instanceof Error && error.message === 'transient' && attempt < 3;
    });
    const fn = vi.fn((attempt: number) => {
      if (attempt < 3) throw new Error('transient');
      throw new Error('permanent');
    });
    await expect(
      retry(fn, { maxAttempts: 10, baseDelayMs: 1, maxDelayMs: 1, shouldRetry, sleep: noSleep }),
    ).rejects.toThrow('permanent');
    expect(fn).toHaveBeenCalledTimes(3);
    expect(shouldRetry).toHaveBeenCalledTimes(3);
  });

  it('rejects with a RangeError for invalid options without calling fn', async () => {
    const fn = vi.fn(async () => 'ok');
    const bad: Array<Partial<import('../src/index').RetryOptions>> = [
      { maxAttempts: 0 },
      { maxAttempts: 1.5 },
      { maxAttempts: NaN },
      { baseDelayMs: -1 },
      { baseDelayMs: Infinity },
      { maxDelayMs: -5 },
      { maxDelayMs: NaN },
      { factor: 0.5 },
      { factor: NaN },
    ];
    for (const override of bad) {
      const options = { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 10, ...override };
      await expect(retry(fn, options)).rejects.toBeInstanceOf(RangeError);
    }
    expect(fn).not.toHaveBeenCalled();
  });
});
