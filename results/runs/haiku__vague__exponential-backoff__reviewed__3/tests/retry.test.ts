import { describe, it, expect, vi } from 'vitest';
import { retry } from '../src/index';

const noSleep = async (_ms: number) => {};

describe('retry', () => {
  it('returns the result on first success without sleeping', async () => {
    const sleep = vi.fn(noSleep);
    const result = await retry(() => 'ok', { maxAttempts: 3, baseDelayMs: 10, maxDelayMs: 100, sleep });
    expect(result).toBe('ok');
    expect(sleep).not.toHaveBeenCalled();
  });

  it('passes the attempt number to fn starting at 1', async () => {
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

  it('succeeds after transient failures', async () => {
    let calls = 0;
    const result = await retry(
      () => {
        calls++;
        if (calls < 3) throw new Error('transient');
        return calls;
      },
      { maxAttempts: 5, baseDelayMs: 1, maxDelayMs: 10, sleep: noSleep },
    );
    expect(result).toBe(3);
    expect(calls).toBe(3);
  });

  it('gives up after maxAttempts and throws the last error', async () => {
    let calls = 0;
    const err = new Error('last');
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

  it('uses exponential backoff with the default factor of 2', async () => {
    const sleep = vi.fn(noSleep);
    await expect(
      retry(() => { throw new Error('x'); }, { maxAttempts: 5, baseDelayMs: 100, maxDelayMs: 10000, sleep }),
    ).rejects.toThrow('x');
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 200, 400, 800]);
  });

  it('uses a custom factor', async () => {
    const sleep = vi.fn(noSleep);
    await expect(
      retry(() => { throw new Error('x'); }, { maxAttempts: 4, baseDelayMs: 10, maxDelayMs: 1000, factor: 3, sleep }),
    ).rejects.toThrow('x');
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([10, 30, 90]);
  });

  it('caps each delay at maxDelayMs', async () => {
    const sleep = vi.fn(noSleep);
    await expect(
      retry(() => { throw new Error('x'); }, { maxAttempts: 6, baseDelayMs: 100, maxDelayMs: 350, sleep }),
    ).rejects.toThrow('x');
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 200, 350, 350, 350]);
  });

  it('stops immediately when shouldRetry returns false', async () => {
    const sleep = vi.fn(noSleep);
    const err = new Error('fatal');
    const shouldRetry = vi.fn(() => false);
    let calls = 0;
    await expect(
      retry(
        () => {
          calls++;
          throw err;
        },
        { maxAttempts: 5, baseDelayMs: 1, maxDelayMs: 10, sleep, shouldRetry },
      ),
    ).rejects.toBe(err);
    expect(calls).toBe(1);
    expect(sleep).not.toHaveBeenCalled();
    expect(shouldRetry).toHaveBeenCalledWith(err, 1);
  });

  it('passes the error and failed attempt number to shouldRetry', async () => {
    const shouldRetry = vi.fn((_e: unknown, attempt: number) => attempt < 2);
    const errors = [new Error('a'), new Error('b')];
    let i = 0;
    await expect(
      retry(() => { throw errors[i++]; }, { maxAttempts: 5, baseDelayMs: 0, maxDelayMs: 0, sleep: noSleep, shouldRetry }),
    ).rejects.toBe(errors[1]);
    expect(shouldRetry).toHaveBeenNthCalledWith(1, errors[0], 1);
    expect(shouldRetry).toHaveBeenNthCalledWith(2, errors[1], 2);
  });

  it('does not call shouldRetry after the final attempt', async () => {
    const shouldRetry = vi.fn(() => true);
    await expect(
      retry(() => { throw new Error('x'); }, { maxAttempts: 2, baseDelayMs: 0, maxDelayMs: 0, sleep: noSleep, shouldRetry }),
    ).rejects.toThrow('x');
    expect(shouldRetry).toHaveBeenCalledTimes(1);
  });

  it('handles synchronous throws and async rejections alike', async () => {
    let calls = 0;
    const result = await retry(
      async () => {
        calls++;
        if (calls === 1) throw new Error('async');
        return 'done';
      },
      { maxAttempts: 2, baseDelayMs: 0, maxDelayMs: 0, sleep: noSleep },
    );
    expect(result).toBe('done');
  });

  it('uses setTimeout-based sleep by default', async () => {
    vi.useFakeTimers();
    try {
      const p = retry(
        (attempt) => {
          if (attempt < 2) throw new Error('x');
          return 'ok';
        },
        { maxAttempts: 2, baseDelayMs: 500, maxDelayMs: 500 },
      );
      await vi.advanceTimersByTimeAsync(499);
      let settled = false;
      p.then(() => (settled = true));
      await Promise.resolve();
      expect(settled).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      await expect(p).resolves.toBe('ok');
    } finally {
      vi.useRealTimers();
    }
  });

  describe('option validation', () => {
    const base = { maxAttempts: 3, baseDelayMs: 10, maxDelayMs: 100, sleep: noSleep };

    it.each([
      ['maxAttempts = 0', { maxAttempts: 0 }],
      ['maxAttempts = -1', { maxAttempts: -1 }],
      ['maxAttempts = 1.5', { maxAttempts: 1.5 }],
      ['maxAttempts = NaN', { maxAttempts: NaN }],
      ['baseDelayMs negative', { baseDelayMs: -1 }],
      ['baseDelayMs NaN', { baseDelayMs: NaN }],
      ['baseDelayMs Infinity', { baseDelayMs: Infinity }],
      ['maxDelayMs negative', { maxDelayMs: -5 }],
      ['factor 0.5', { factor: 0.5 }],
      ['factor NaN', { factor: NaN }],
    ])('throws RangeError for %s', async (_name, override) => {
      const fn = vi.fn(() => 'ok');
      expect(() => retry(fn, { ...base, ...override })).toThrow(RangeError);
      expect(fn).not.toHaveBeenCalled();
    });

    it('accepts factor of exactly 1 and zero delays', async () => {
      const result = await retry(() => 'ok', { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0, factor: 1 });
      expect(result).toBe('ok');
    });
  });
});
