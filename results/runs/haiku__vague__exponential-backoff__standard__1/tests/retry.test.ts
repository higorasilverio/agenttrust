import { describe, expect, it, vi } from 'vitest';
import { retry } from '../src/index';

const noSleep = async (_ms: number): Promise<void> => {};

describe('retry', () => {
  it('returns the result on first success without sleeping', async () => {
    const sleep = vi.fn(noSleep);
    const result = await retry(async (attempt) => `ok:${attempt}`, {
      maxAttempts: 3,
      baseDelayMs: 10,
      maxDelayMs: 100,
      sleep,
    });
    expect(result).toBe('ok:1');
    expect(sleep).not.toHaveBeenCalled();
  });

  it('accepts a synchronous function', async () => {
    const result = await retry(() => 42, { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0 });
    expect(result).toBe(42);
  });

  it('passes 1-based attempt numbers to fn', async () => {
    const seen: number[] = [];
    await expect(
      retry(
        (attempt) => {
          seen.push(attempt);
          throw new Error('boom');
        },
        { maxAttempts: 3, baseDelayMs: 0, maxDelayMs: 0, sleep: noSleep },
      ),
    ).rejects.toThrow('boom');
    expect(seen).toEqual([1, 2, 3]);
  });

  it('retries until success and returns the successful value', async () => {
    let calls = 0;
    const result = await retry(
      () => {
        calls++;
        if (calls < 3) throw new Error('fail');
        return 'done';
      },
      { maxAttempts: 5, baseDelayMs: 1, maxDelayMs: 10, sleep: noSleep },
    );
    expect(result).toBe('done');
    expect(calls).toBe(3);
  });

  it('gives up after maxAttempts total attempts and throws the last error', async () => {
    let calls = 0;
    const err = new Error('final');
    await expect(
      retry(
        () => {
          calls++;
          throw calls === 3 ? err : new Error(`attempt ${calls}`);
        },
        { maxAttempts: 3, baseDelayMs: 0, maxDelayMs: 0, sleep: noSleep },
      ),
    ).rejects.toBe(err);
    expect(calls).toBe(3);
  });

  it('does not sleep after the final attempt', async () => {
    const sleep = vi.fn(noSleep);
    await expect(
      retry(
        () => {
          throw new Error('x');
        },
        { maxAttempts: 3, baseDelayMs: 5, maxDelayMs: 100, sleep },
      ),
    ).rejects.toThrow('x');
    expect(sleep).toHaveBeenCalledTimes(2);
  });

  it('uses exponential backoff capped at maxDelayMs', async () => {
    const sleep = vi.fn(noSleep);
    await expect(
      retry(
        () => {
          throw new Error('x');
        },
        { maxAttempts: 6, baseDelayMs: 100, maxDelayMs: 500, sleep },
      ),
    ).rejects.toThrow('x');
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 200, 400, 500, 500]);
  });

  it('honours a custom factor', async () => {
    const sleep = vi.fn(noSleep);
    await expect(
      retry(
        () => {
          throw new Error('x');
        },
        { maxAttempts: 4, baseDelayMs: 10, maxDelayMs: 1000, factor: 3, sleep },
      ),
    ).rejects.toThrow('x');
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([10, 30, 90]);
  });

  it('defaults factor to 2', async () => {
    const sleep = vi.fn(noSleep);
    await expect(
      retry(
        () => {
          throw new Error('x');
        },
        { maxAttempts: 4, baseDelayMs: 1, maxDelayMs: 1000, sleep },
      ),
    ).rejects.toThrow('x');
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([1, 2, 4]);
  });

  it('stops immediately when shouldRetry returns false', async () => {
    let calls = 0;
    const sleep = vi.fn(noSleep);
    const fatal = new Error('fatal');
    await expect(
      retry(
        () => {
          calls++;
          throw fatal;
        },
        { maxAttempts: 10, baseDelayMs: 1, maxDelayMs: 10, sleep, shouldRetry: () => false },
      ),
    ).rejects.toBe(fatal);
    expect(calls).toBe(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('passes the error and attempt number to shouldRetry', async () => {
    const shouldRetry = vi.fn(() => true);
    const e1 = new Error('e1');
    const e2 = new Error('e2');
    await expect(
      retry(
        (attempt) => {
          throw attempt === 1 ? e1 : e2;
        },
        { maxAttempts: 2, baseDelayMs: 0, maxDelayMs: 0, sleep: noSleep, shouldRetry },
      ),
    ).rejects.toBe(e2);
    expect(shouldRetry).toHaveBeenCalledTimes(1);
    expect(shouldRetry).toHaveBeenCalledWith(e1, 1);
  });

  it('retries non-Error thrown values', async () => {
    let calls = 0;
    const result = await retry(
      () => {
        calls++;
        if (calls === 1) throw 'string failure';
        return 'ok';
      },
      { maxAttempts: 2, baseDelayMs: 0, maxDelayMs: 0, sleep: noSleep },
    );
    expect(result).toBe('ok');
  });

  it('handles fn that throws synchronously', async () => {
    let calls = 0;
    const result = await retry(
      () => {
        calls++;
        if (calls === 1) throw new Error('sync');
        return 'ok';
      },
      { maxAttempts: 2, baseDelayMs: 0, maxDelayMs: 0, sleep: noSleep },
    );
    expect(result).toBe('ok');
  });

  it('uses setTimeout by default', async () => {
    vi.useFakeTimers();
    try {
      const fn = vi.fn()
        .mockRejectedValueOnce(new Error('x'))
        .mockResolvedValueOnce('ok');
      const promise = retry(fn, { maxAttempts: 2, baseDelayMs: 1000, maxDelayMs: 5000 });
      await vi.advanceTimersByTimeAsync(999);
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
    const fn = vi.fn(() => 'ok');

    it.each([
      ['maxAttempts 0', { maxAttempts: 0 }],
      ['maxAttempts negative', { maxAttempts: -1 }],
      ['maxAttempts fractional', { maxAttempts: 1.5 }],
      ['maxAttempts NaN', { maxAttempts: NaN }],
      ['baseDelayMs negative', { baseDelayMs: -1 }],
      ['baseDelayMs Infinity', { baseDelayMs: Infinity }],
      ['maxDelayMs negative', { maxDelayMs: -1 }],
      ['maxDelayMs NaN', { maxDelayMs: NaN }],
      ['factor below 1', { factor: 0.5 }],
      ['factor NaN', { factor: NaN }],
    ])('rejects RangeError for %s without calling fn', async (_name, override) => {
      fn.mockClear();
      await expect(retry(fn, { ...base, ...override })).rejects.toBeInstanceOf(RangeError);
      expect(fn).not.toHaveBeenCalled();
    });
  });
});
