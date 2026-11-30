import { describe, it, expect, vi } from 'vitest';
import { retry } from '../src/index';

const base = { maxAttempts: 3, baseDelayMs: 100, maxDelayMs: 1000 };
const fakeSleep = () => {
  const calls: number[] = [];
  return {
    calls,
    sleep: async (ms: number) => {
      calls.push(ms);
    },
  };
};

describe('retry', () => {
  it('returns the result on first success, passing attempt 1', async () => {
    const fn = vi.fn(async (_a: number) => 'ok');
    expect(await retry(fn, base)).toBe('ok');
    expect(fn).toHaveBeenCalledWith(1);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('retries failures, passing increasing attempt numbers, then succeeds', async () => {
    const { sleep, calls } = fakeSleep();
    const fn = vi.fn(async (a: number) => {
      if (a < 3) throw new Error('fail' + a);
      return 'done';
    });
    expect(await retry(fn, { ...base, sleep })).toBe('done');
    expect(fn.mock.calls.map((c) => c[0])).toEqual([1, 2, 3]);
    expect(calls).toEqual([100, 200]);
  });

  it('works with synchronous fn that throws', async () => {
    const { sleep } = fakeSleep();
    const fn = (a: number) => {
      if (a < 2) throw new Error('x');
      return a;
    };
    expect(await retry(fn, { ...base, sleep })).toBe(2);
  });

  it('gives up after maxAttempts with the last error', async () => {
    const { sleep, calls } = fakeSleep();
    const fn = vi.fn(async (a: number) => {
      throw new Error('fail' + a);
    });
    await expect(retry(fn, { ...base, maxAttempts: 4, sleep })).rejects.toThrow('fail4');
    expect(fn).toHaveBeenCalledTimes(4);
    expect(calls).toEqual([100, 200, 400]); // no sleep after the last attempt
  });

  it('maxAttempts 1 means no retry and no sleep', async () => {
    const { sleep, calls } = fakeSleep();
    const fn = vi.fn(async () => {
      throw new Error('boom');
    });
    await expect(retry(fn, { ...base, maxAttempts: 1, sleep })).rejects.toThrow('boom');
    expect(calls).toEqual([]);
  });

  it('caps delay at maxDelayMs', async () => {
    const { sleep, calls } = fakeSleep();
    const fn = async () => {
      throw new Error('x');
    };
    await expect(
      retry(fn, { maxAttempts: 5, baseDelayMs: 100, maxDelayMs: 250, sleep }),
    ).rejects.toThrow('x');
    expect(calls).toEqual([100, 200, 250, 250]);
  });

  it('uses a custom factor', async () => {
    const { sleep, calls } = fakeSleep();
    const fn = async () => {
      throw new Error('x');
    };
    await expect(retry(fn, { ...base, maxAttempts: 4, factor: 3, sleep })).rejects.toThrow();
    expect(calls).toEqual([100, 300, 900]);
  });

  it('rethrows non-Error values as-is', async () => {
    const { sleep } = fakeSleep();
    await expect(
      retry(async () => {
        throw 'str';
      }, { ...base, maxAttempts: 2, sleep }),
    ).rejects.toBe('str');
  });

  it('stops when shouldRetry returns false, receiving error and attempt', async () => {
    const { sleep, calls } = fakeSleep();
    const shouldRetry = vi.fn((e: unknown, a: number) => a < 2);
    const fn = vi.fn(async (a: number) => {
      throw new Error('e' + a);
    });
    await expect(retry(fn, { ...base, maxAttempts: 5, shouldRetry, sleep })).rejects.toThrow('e2');
    expect(fn).toHaveBeenCalledTimes(2);
    expect(shouldRetry).toHaveBeenNthCalledWith(1, expect.any(Error), 1);
    expect(shouldRetry).toHaveBeenNthCalledWith(2, expect.any(Error), 2);
    expect(calls).toEqual([100]);
  });

  it('does not call shouldRetry after the final attempt', async () => {
    const { sleep } = fakeSleep();
    const shouldRetry = vi.fn(() => true);
    await expect(
      retry(async () => {
        throw new Error('x');
      }, { ...base, maxAttempts: 2, shouldRetry, sleep }),
    ).rejects.toThrow();
    expect(shouldRetry).toHaveBeenCalledTimes(1);
  });

  it('uses real setTimeout by default', async () => {
    vi.useFakeTimers();
    try {
      const fn = vi.fn(async (a: number) => {
        if (a < 2) throw new Error('x');
        return 'ok';
      });
      const p = retry(fn, base);
      await vi.advanceTimersByTimeAsync(99);
      expect(fn).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(1);
      expect(await p).toBe('ok');
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('retry option validation', () => {
  const bad: [string, object][] = [
    ['maxAttempts 0', { maxAttempts: 0 }],
    ['maxAttempts negative', { maxAttempts: -1 }],
    ['maxAttempts non-integer', { maxAttempts: 1.5 }],
    ['maxAttempts NaN', { maxAttempts: NaN }],
    ['maxAttempts Infinity', { maxAttempts: Infinity }],
    ['baseDelayMs negative', { baseDelayMs: -1 }],
    ['baseDelayMs NaN', { baseDelayMs: NaN }],
    ['baseDelayMs Infinity', { baseDelayMs: Infinity }],
    ['maxDelayMs negative', { maxDelayMs: -1 }],
    ['maxDelayMs NaN', { maxDelayMs: NaN }],
    ['maxDelayMs less than baseDelayMs', { maxDelayMs: 50 }],
    ['factor 0', { factor: 0 }],
    ['factor negative', { factor: -2 }],
    ['factor below 1', { factor: 0.5 }],
    ['factor NaN', { factor: NaN }],
    ['factor Infinity', { factor: Infinity }],
  ];
  it.each(bad)('rejects with RangeError before calling fn: %s', async (_name, override) => {
    const fn = vi.fn(async () => 'x');
    await expect(retry(fn, { ...base, ...override })).rejects.toBeInstanceOf(RangeError);
    expect(fn).not.toHaveBeenCalled();
  });

  it('accepts boundary values', async () => {
    const { sleep } = fakeSleep();
    await expect(
      retry(async () => 'x', { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0, factor: 1, sleep }),
    ).resolves.toBe('x');
  });
});
