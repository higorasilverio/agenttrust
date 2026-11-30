import { describe, expect, test, vi } from 'vitest';
import { retry } from '../src/index';

const noSleep = async (_ms: number) => {};

describe('retry: backoff delays (SPEC: exponential backoff, capped)', () => {
  test('waits baseDelayMs, then multiplies by factor after each failure', async () => {
    const sleep = vi.fn(noSleep);
    const fn = vi.fn(async () => {
      throw new Error('down');
    });

    await expect(
      retry(fn, { maxAttempts: 4, baseDelayMs: 10, maxDelayMs: 1000, factor: 3, sleep }),
    ).rejects.toThrow('down');

    expect(sleep.mock.calls.map((c) => c[0])).toEqual([10, 30, 90]);
  });

  test('defaults factor to 2', async () => {
    const sleep = vi.fn(noSleep);
    const fn = vi.fn(async () => {
      throw new Error('down');
    });

    await expect(retry(fn, { maxAttempts: 4, baseDelayMs: 5, maxDelayMs: 1000, sleep })).rejects.toThrow();

    expect(sleep.mock.calls.map((c) => c[0])).toEqual([5, 10, 20]);
  });

  test('never waits more than maxDelayMs', async () => {
    const sleep = vi.fn(noSleep);
    const fn = vi.fn(async () => {
      throw new Error('down');
    });

    await expect(retry(fn, { maxAttempts: 6, baseDelayMs: 10, maxDelayMs: 50, sleep })).rejects.toThrow();

    expect(sleep.mock.calls.map((c) => c[0])).toEqual([10, 20, 40, 50, 50]);
  });

  test('does not sleep after the final failed attempt', async () => {
    const sleep = vi.fn(noSleep);
    const fn = vi.fn(async () => {
      throw new Error('down');
    });

    await expect(retry(fn, { maxAttempts: 2, baseDelayMs: 10, maxDelayMs: 100, sleep })).rejects.toThrow();

    expect(sleep).toHaveBeenCalledTimes(1);
  });

  test('does not sleep when the first attempt succeeds', async () => {
    const sleep = vi.fn(noSleep);

    await expect(retry(async () => 'ok', { maxAttempts: 3, baseDelayMs: 10, maxDelayMs: 100, sleep })).resolves.toBe('ok');

    expect(sleep).not.toHaveBeenCalled();
  });

  test('default sleep uses real timers (resolves after roughly baseDelayMs)', async () => {
    const start = Date.now();
    const fn = vi.fn<(attempt: number) => Promise<string>>().mockRejectedValueOnce(new Error('1')).mockResolvedValue('ok');

    await expect(retry(fn, { maxAttempts: 2, baseDelayMs: 20, maxDelayMs: 100 })).resolves.toBe('ok');

    expect(Date.now() - start).toBeGreaterThanOrEqual(15);
  });
});

describe('retry: attempts and results (SPEC: maxAttempts, last error)', () => {
  test('passes the 1-based attempt number to fn', async () => {
    const seen: number[] = [];
    const fn = async (attempt: number) => {
      seen.push(attempt);
      if (attempt < 3) throw new Error('retry me');
      return 'done';
    };

    await expect(retry(fn, { maxAttempts: 5, baseDelayMs: 0, maxDelayMs: 0, sleep: noSleep })).resolves.toBe('done');
    expect(seen).toEqual([1, 2, 3]);
  });

  test('gives up after exactly maxAttempts total attempts', async () => {
    const fn = vi.fn(async () => {
      throw new Error('down');
    });

    await expect(retry(fn, { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0, sleep: noSleep })).rejects.toThrow('down');
    expect(fn).toHaveBeenCalledTimes(1);
  });

  test('rejects with the last error, not the first', async () => {
    const fn = vi
      .fn<(attempt: number) => Promise<string>>()
      .mockRejectedValueOnce(new Error('first'))
      .mockRejectedValueOnce(new Error('second'))
      .mockRejectedValueOnce(new Error('third'));

    await expect(retry(fn, { maxAttempts: 3, baseDelayMs: 0, maxDelayMs: 0, sleep: noSleep })).rejects.toThrow('third');
  });

  test('a synchronous throw from fn is treated as a failed attempt', async () => {
    const fn = vi.fn((attempt: number) => {
      if (attempt === 1) throw new Error('sync');
      return 'ok';
    });

    await expect(retry(fn, { maxAttempts: 2, baseDelayMs: 0, maxDelayMs: 0, sleep: noSleep })).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledTimes(2);
  });

  test('supports a synchronous fn that returns a value', async () => {
    await expect(retry(() => 42, { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0 })).resolves.toBe(42);
  });
});

describe('retry: shouldRetry (SPEC: stop when shouldRetry says no)', () => {
  test('stops immediately and rethrows the error when shouldRetry returns false', async () => {
    const fn = vi.fn(async () => {
      throw new Error('fatal');
    });
    const shouldRetry = vi.fn(() => false);
    const sleep = vi.fn(noSleep);

    await expect(retry(fn, { maxAttempts: 5, baseDelayMs: 1, maxDelayMs: 10, shouldRetry, sleep })).rejects.toThrow('fatal');

    expect(fn).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  test('receives the error and the failed attempt number', async () => {
    const err = new Error('boom');
    const fn = vi.fn<(attempt: number) => Promise<string>>().mockRejectedValueOnce(err).mockResolvedValue('ok');
    const shouldRetry = vi.fn(() => true);

    await retry(fn, { maxAttempts: 3, baseDelayMs: 0, maxDelayMs: 0, shouldRetry, sleep: noSleep });

    expect(shouldRetry).toHaveBeenCalledTimes(1);
    expect(shouldRetry).toHaveBeenCalledWith(err, 1);
  });

  test('retries only while shouldRetry returns true', async () => {
    const fn = vi.fn(async () => {
      throw new Error('transient');
    });
    const shouldRetry = (_e: unknown, attempt: number) => attempt < 2;

    await expect(retry(fn, { maxAttempts: 10, baseDelayMs: 0, maxDelayMs: 0, shouldRetry, sleep: noSleep })).rejects.toThrow('transient');
    expect(fn).toHaveBeenCalledTimes(2);
  });

  test('shouldRetry is not consulted after the last allowed attempt', async () => {
    const fn = vi.fn(async () => {
      throw new Error('down');
    });
    const shouldRetry = vi.fn(() => true);

    await expect(retry(fn, { maxAttempts: 2, baseDelayMs: 0, maxDelayMs: 0, shouldRetry, sleep: noSleep })).rejects.toThrow();

    expect(shouldRetry).toHaveBeenCalledTimes(1);
  });
});

describe('retry: option validation (SPEC: RangeError before any work)', () => {
  const base = { maxAttempts: 3, baseDelayMs: 10, maxDelayMs: 100, sleep: noSleep };

  test.each([
    ['maxAttempts 0', { maxAttempts: 0 }],
    ['maxAttempts negative', { maxAttempts: -1 }],
    ['maxAttempts fractional', { maxAttempts: 1.5 }],
    ['maxAttempts NaN', { maxAttempts: Number.NaN }],
    ['maxAttempts Infinity', { maxAttempts: Number.POSITIVE_INFINITY }],
    ['baseDelayMs negative', { baseDelayMs: -1 }],
    ['baseDelayMs NaN', { baseDelayMs: Number.NaN }],
    ['maxDelayMs negative', { maxDelayMs: -5 }],
    ['maxDelayMs Infinity', { maxDelayMs: Number.POSITIVE_INFINITY }],
    ['factor below 1', { factor: 0.5 }],
    ['factor NaN', { factor: Number.NaN }],
  ])('throws RangeError for %s without calling fn', async (_label, overrides) => {
    const fn = vi.fn(async () => 'ok');
    const sleep = vi.fn(noSleep);

    await expect(retry(fn, { ...base, sleep, ...overrides })).rejects.toBeInstanceOf(RangeError);
    expect(fn).not.toHaveBeenCalled();
    expect(sleep).not.toHaveBeenCalled();
  });

  test('accepts zero delays and maxAttempts of 1', async () => {
    await expect(
      retry(async () => 'ok', { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0, factor: 1, sleep: noSleep }),
    ).resolves.toBe('ok');
  });
});
