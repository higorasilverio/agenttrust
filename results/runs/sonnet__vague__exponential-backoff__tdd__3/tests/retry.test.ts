import { describe, it, expect, vi } from 'vitest';
import { retry } from '../src/index';

const base = { maxAttempts: 3, baseDelayMs: 100, maxDelayMs: 1000 };

describe('retry', () => {
  it('returns the result on first success, passing attempt 1', async () => {
    const sleep = vi.fn(async () => {});
    const fn = vi.fn(async (_a: number) => 'ok');
    await expect(retry(fn, { ...base, sleep })).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledWith(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('retries failures, passing increasing attempt numbers, and returns eventual success', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const fn = vi.fn(async (a: number) => {
      if (a < 3) throw new Error('fail' + a);
      return 'done';
    });
    await expect(retry(fn, { ...base, sleep })).resolves.toBe('done');
    expect(fn.mock.calls.map((c) => c[0])).toEqual([1, 2, 3]);
  });

  it('waits baseDelayMs, multiplied by factor (default 2) after each failure', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    await expect(
      retry(() => { throw new Error('x'); }, { ...base, maxAttempts: 4, sleep }),
    ).rejects.toThrow('x');
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 200, 400]);
  });

  it('uses a custom factor', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    await retry(() => { throw new Error('x'); }, { ...base, factor: 3, sleep }).catch(() => {});
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 300]);
  });

  it('caps the wait at maxDelayMs', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    await retry(() => { throw new Error('x'); }, { ...base, maxAttempts: 5, maxDelayMs: 250, sleep }).catch(() => {});
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 200, 250, 250]);
  });

  it('gives up after maxAttempts and rejects with the last error', async () => {
    const sleep = async () => {};
    const fn = vi.fn(async (a: number) => { throw new Error('e' + a); });
    await expect(retry(fn, { ...base, sleep })).rejects.toThrow('e3');
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it('works with synchronous fn that returns a value or throws', async () => {
    const sleep = async () => {};
    await expect(retry(() => 5, { ...base, sleep })).resolves.toBe(5);
    await expect(retry(() => { throw new Error('s'); }, { ...base, sleep })).rejects.toThrow('s');
  });

  it('stops when shouldRetry says no, rejecting with that error', async () => {
    const sleep = vi.fn(async () => {});
    const shouldRetry = vi.fn((_e: unknown, a: number) => a < 2);
    const fn = vi.fn(async (a: number) => { throw new Error('e' + a); });
    await expect(retry(fn, { ...base, maxAttempts: 5, sleep, shouldRetry })).rejects.toThrow('e2');
    expect(fn).toHaveBeenCalledTimes(2);
    expect(shouldRetry).toHaveBeenNthCalledWith(1, expect.any(Error), 1);
    expect(shouldRetry).toHaveBeenNthCalledWith(2, expect.any(Error), 2);
  });

  it('does not sleep after the final attempt', async () => {
    const sleep = vi.fn(async () => {});
    await retry(() => { throw new Error('x'); }, { ...base, maxAttempts: 1, sleep }).catch(() => {});
    expect(sleep).not.toHaveBeenCalled();
  });

  it('defaults to real setTimeout when no sleep is given', async () => {
    vi.useFakeTimers();
    try {
      const fn = vi.fn(async (a: number) => {
        if (a < 2) throw new Error('x');
        return 'ok';
      });
      const p = retry(fn, { ...base, baseDelayMs: 50 });
      await vi.advanceTimersByTimeAsync(49);
      expect(fn).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(1);
      await expect(p).resolves.toBe('ok');
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('retry option validation', () => {
  const sleep = async () => {};
  const bad: [string, object][] = [
    ['maxAttempts 0', { maxAttempts: 0 }],
    ['maxAttempts negative', { maxAttempts: -1 }],
    ['maxAttempts fractional', { maxAttempts: 1.5 }],
    ['maxAttempts NaN', { maxAttempts: NaN }],
    ['baseDelayMs negative', { baseDelayMs: -1 }],
    ['baseDelayMs NaN', { baseDelayMs: NaN }],
    ['maxDelayMs negative', { maxDelayMs: -1 }],
    ['maxDelayMs NaN', { maxDelayMs: NaN }],
    ['factor below 1', { factor: 0.5 }],
    ['factor NaN', { factor: NaN }],
  ];
  it.each(bad)('rejects with RangeError before calling fn: %s', async (_name, override) => {
    const fn = vi.fn(async () => 'x');
    await expect(retry(fn, { ...base, sleep, ...override })).rejects.toBeInstanceOf(RangeError);
    expect(fn).not.toHaveBeenCalled();
  });
});
