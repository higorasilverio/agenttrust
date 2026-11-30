import { describe, it, expect, vi } from 'vitest';
import { retry } from '../src/index';

function recordingSleep() {
  const calls: number[] = [];
  const sleep = vi.fn(async (ms: number) => {
    calls.push(ms);
  });
  return { sleep, calls };
}

const base = { maxAttempts: 5, baseDelayMs: 100, maxDelayMs: 1000 };

describe('retry', () => {
  it('returns the value on first success without sleeping', async () => {
    const { sleep, calls } = recordingSleep();
    const result = await retry(async () => 'ok', { ...base, sleep });
    expect(result).toBe('ok');
    expect(calls).toEqual([]);
  });

  it('passes 1-based attempt numbers to fn', async () => {
    const { sleep } = recordingSleep();
    const seen: number[] = [];
    await expect(
      retry(
        (attempt) => {
          seen.push(attempt);
          throw new Error('boom');
        },
        { ...base, maxAttempts: 3, sleep },
      ),
    ).rejects.toThrow('boom');
    expect(seen).toEqual([1, 2, 3]);
  });

  it('succeeds after failures and returns the successful value', async () => {
    const { sleep } = recordingSleep();
    const result = await retry(
      (attempt) => {
        if (attempt < 3) throw new Error('fail');
        return attempt * 10;
      },
      { ...base, sleep },
    );
    expect(result).toBe(30);
  });

  it('uses exponential backoff with default factor 2', async () => {
    const { sleep, calls } = recordingSleep();
    await expect(
      retry(
        () => {
          throw new Error('x');
        },
        { maxAttempts: 5, baseDelayMs: 100, maxDelayMs: 10_000, sleep },
      ),
    ).rejects.toThrow('x');
    // 4 waits between 5 attempts
    expect(calls).toEqual([100, 200, 400, 800]);
  });

  it('honours a custom factor', async () => {
    const { sleep, calls } = recordingSleep();
    await expect(
      retry(
        () => {
          throw new Error('x');
        },
        { maxAttempts: 4, baseDelayMs: 10, maxDelayMs: 10_000, factor: 3, sleep },
      ),
    ).rejects.toThrow('x');
    expect(calls).toEqual([10, 30, 90]);
  });

  it('caps each delay at maxDelayMs', async () => {
    const { sleep, calls } = recordingSleep();
    await expect(
      retry(
        () => {
          throw new Error('x');
        },
        { maxAttempts: 6, baseDelayMs: 100, maxDelayMs: 300, sleep },
      ),
    ).rejects.toThrow('x');
    expect(calls).toEqual([100, 200, 300, 300, 300]);
  });

  it('gives up after maxAttempts and throws the last error', async () => {
    const { sleep } = recordingSleep();
    let n = 0;
    const err = await retry(
      () => {
        n++;
        throw new Error(`err${n}`);
      },
      { ...base, maxAttempts: 3, sleep },
    ).catch((e: unknown) => e);
    expect(n).toBe(3);
    expect((err as Error).message).toBe('err3');
  });

  it('does not sleep after the final attempt', async () => {
    const { sleep, calls } = recordingSleep();
    await expect(
      retry(
        () => {
          throw new Error('x');
        },
        { ...base, maxAttempts: 2, sleep },
      ),
    ).rejects.toThrow('x');
    expect(calls).toHaveLength(1);
  });

  it('maxAttempts of 1 means no retries', async () => {
    const { sleep, calls } = recordingSleep();
    const fn = vi.fn(() => {
      throw new Error('x');
    });
    await expect(retry(fn, { ...base, maxAttempts: 1, sleep })).rejects.toThrow('x');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(calls).toEqual([]);
  });

  it('stops immediately when shouldRetry returns false and rethrows that error', async () => {
    const { sleep, calls } = recordingSleep();
    const fatal = new Error('fatal');
    const fn = vi.fn(() => {
      throw fatal;
    });
    await expect(
      retry(fn, { ...base, sleep, shouldRetry: () => false }),
    ).rejects.toBe(fatal);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(calls).toEqual([]);
  });

  it('passes the error and failed attempt number to shouldRetry', async () => {
    const { sleep } = recordingSleep();
    const shouldRetry = vi.fn(() => true);
    const e1 = new Error('e1');
    const e2 = new Error('e2');
    let n = 0;
    await expect(
      retry(
        () => {
          n++;
          throw n === 1 ? e1 : e2;
        },
        { ...base, maxAttempts: 3, sleep, shouldRetry },
      ),
    ).rejects.toBe(e2);
    expect(shouldRetry).toHaveBeenNthCalledWith(1, e1, 1);
    expect(shouldRetry).toHaveBeenNthCalledWith(2, e2, 2);
    expect(shouldRetry).toHaveBeenCalledTimes(2);
  });

  it('treats a synchronous throw as a failure', async () => {
    const { sleep } = recordingSleep();
    const result = await retry(
      (attempt) => {
        if (attempt === 1) throw new Error('sync');
        return 'recovered';
      },
      { ...base, sleep },
    );
    expect(result).toBe('recovered');
  });

  it('uses the default setTimeout sleep when none is given', async () => {
    vi.useFakeTimers();
    try {
      const p = retry(
        (attempt) => {
          if (attempt < 2) throw new Error('x');
          return 'done';
        },
        { maxAttempts: 2, baseDelayMs: 500, maxDelayMs: 1000 },
      );
      await vi.advanceTimersByTimeAsync(499);
      let settled = false;
      void p.then(() => (settled = true));
      await Promise.resolve();
      expect(settled).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      await expect(p).resolves.toBe('done');
    } finally {
      vi.useRealTimers();
    }
  });

  describe('option validation', () => {
    it.each([
      ['maxAttempts 0', { maxAttempts: 0 }],
      ['maxAttempts negative', { maxAttempts: -1 }],
      ['maxAttempts fractional', { maxAttempts: 1.5 }],
      ['maxAttempts NaN', { maxAttempts: NaN }],
      ['baseDelayMs negative', { baseDelayMs: -1 }],
      ['baseDelayMs Infinity', { baseDelayMs: Infinity }],
      ['maxDelayMs negative', { maxDelayMs: -5 }],
      ['maxDelayMs NaN', { maxDelayMs: NaN }],
      ['factor below 1', { factor: 0.5 }],
      ['factor NaN', { factor: NaN }],
    ])('rejects with RangeError for %s without calling fn', async (_label, override) => {
      const fn = vi.fn(async () => 'x');
      const { sleep } = recordingSleep();
      await expect(retry(fn, { ...base, sleep, ...override })).rejects.toBeInstanceOf(
        RangeError,
      );
      expect(fn).not.toHaveBeenCalled();
    });
  });
});
