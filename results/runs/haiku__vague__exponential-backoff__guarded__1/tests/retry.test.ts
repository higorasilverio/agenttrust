import { describe, expect, test, vi } from 'vitest';
import { retry } from '../src/index';

/** Builds a sleep spy that records each requested delay and resolves immediately. */
function recordingSleep() {
  const delays: number[] = [];
  const sleep = vi.fn(async (ms: number) => {
    delays.push(ms);
  });
  return { sleep, delays };
}

/** An operation that fails `failures` times with Error(`fail-N`), then returns 'ok'. */
function failingThen(failures: number) {
  const attempts: number[] = [];
  const fn = vi.fn(async (attempt: number) => {
    attempts.push(attempt);
    if (attempts.length <= failures) {
      throw new Error(`fail-${attempt}`);
    }
    return 'ok';
  });
  return { fn, attempts };
}

describe('retry: success path', () => {
  test('resolves with the value and does not sleep when the first attempt succeeds', async () => {
    const { sleep, delays } = recordingSleep();
    const fn = vi.fn(async () => 42);

    await expect(retry(fn, { maxAttempts: 3, baseDelayMs: 10, maxDelayMs: 100, sleep })).resolves.toBe(42);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
    expect(delays).toEqual([]);
  });

  test('accepts a synchronous function and returns its value', async () => {
    const { sleep } = recordingSleep();

    await expect(retry(() => 'sync', { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0, sleep })).resolves.toBe('sync');
  });

  test('retries a synchronous function that throws', async () => {
    const { sleep } = recordingSleep();
    let calls = 0;
    const fn = (): string => {
      calls++;
      if (calls < 2) throw new Error('sync boom');
      return 'recovered';
    };

    await expect(retry(fn, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 1, sleep })).resolves.toBe('recovered');
    expect(calls).toBe(2);
  });

  test('passes the attempt number to fn, starting at 1', async () => {
    const { sleep } = recordingSleep();
    const { fn, attempts } = failingThen(2);

    await retry(fn, { maxAttempts: 5, baseDelayMs: 1, maxDelayMs: 10, sleep });
    expect(attempts).toEqual([1, 2, 3]);
  });
});

describe('retry: exponential backoff', () => {
  test('waits baseDelayMs, then multiplies by factor after each failure', async () => {
    const { sleep, delays } = recordingSleep();
    const { fn } = failingThen(3);

    await retry(fn, { maxAttempts: 4, baseDelayMs: 10, maxDelayMs: 1000, factor: 2, sleep });
    expect(delays).toEqual([10, 20, 40]);
  });

  test('uses a default factor of 2 when factor is omitted', async () => {
    const { sleep, delays } = recordingSleep();
    const { fn } = failingThen(3);

    await retry(fn, { maxAttempts: 4, baseDelayMs: 5, maxDelayMs: 1000, sleep });
    expect(delays).toEqual([5, 10, 20]);
  });

  test('honours a custom factor', async () => {
    const { sleep, delays } = recordingSleep();
    const { fn } = failingThen(3);

    await retry(fn, { maxAttempts: 4, baseDelayMs: 1, maxDelayMs: 1000, factor: 3, sleep });
    expect(delays).toEqual([1, 3, 9]);
  });

  test('never waits longer than maxDelayMs', async () => {
    const { sleep, delays } = recordingSleep();
    const { fn } = failingThen(4);

    await retry(fn, { maxAttempts: 5, baseDelayMs: 10, maxDelayMs: 50, factor: 10, sleep });
    expect(delays).toEqual([10, 50, 50, 50]);
  });

  test('does not sleep after the final failed attempt', async () => {
    const { sleep, delays } = recordingSleep();
    const fn = vi.fn(async () => {
      throw new Error('down');
    });

    await expect(retry(fn, { maxAttempts: 3, baseDelayMs: 10, maxDelayMs: 100, sleep })).rejects.toThrow('down');
    expect(fn).toHaveBeenCalledTimes(3);
    expect(delays).toEqual([10, 20]);
  });

  test('uses the default setTimeout-based sleep when none is given', async () => {
    const fn = vi.fn(async (attempt: number) => {
      if (attempt < 2) throw new Error('first');
      return 'done';
    });

    await expect(retry(fn, { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: 5 })).resolves.toBe('done');
    expect(fn).toHaveBeenCalledTimes(2);
  });
});

describe('retry: giving up', () => {
  test('stops after maxAttempts total attempts and rejects', async () => {
    const { sleep } = recordingSleep();
    const fn = vi.fn(async () => {
      throw new Error('down');
    });

    await expect(retry(fn, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 1, sleep })).rejects.toThrow('down');
    expect(fn).toHaveBeenCalledTimes(3);
  });

  test('rejects with the last error, not the first', async () => {
    const { sleep } = recordingSleep();
    const { fn } = failingThen(10);

    await expect(retry(fn, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 1, sleep })).rejects.toThrow('fail-3');
  });

  test('maxAttempts of 1 means no retries and no sleeps', async () => {
    const { sleep } = recordingSleep();
    const fn = vi.fn(async () => {
      throw new Error('once');
    });

    await expect(retry(fn, { maxAttempts: 1, baseDelayMs: 1, maxDelayMs: 1, sleep })).rejects.toThrow('once');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });
});

describe('retry: shouldRetry', () => {
  test('stops immediately with the error when shouldRetry returns false', async () => {
    const { sleep } = recordingSleep();
    const fn = vi.fn(async () => {
      throw new Error('fatal');
    });
    const shouldRetry = vi.fn(() => false);

    await expect(
      retry(fn, { maxAttempts: 5, baseDelayMs: 1, maxDelayMs: 1, shouldRetry, sleep }),
    ).rejects.toThrow('fatal');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  test('receives the error and the attempt number that just failed', async () => {
    const { sleep } = recordingSleep();
    const { fn } = failingThen(2);
    const shouldRetry = vi.fn(() => true);

    await retry(fn, { maxAttempts: 5, baseDelayMs: 1, maxDelayMs: 1, shouldRetry, sleep });
    expect(shouldRetry).toHaveBeenNthCalledWith(1, new Error('fail-1'), 1);
    expect(shouldRetry).toHaveBeenNthCalledWith(2, new Error('fail-2'), 2);
    expect(shouldRetry).toHaveBeenCalledTimes(2);
  });

  test('can stop partway through, rejecting with the error from that attempt', async () => {
    const { sleep } = recordingSleep();
    const { fn } = failingThen(5);
    const shouldRetry = (_error: unknown, attempt: number) => attempt < 2;

    await expect(
      retry(fn, { maxAttempts: 5, baseDelayMs: 1, maxDelayMs: 1, shouldRetry, sleep }),
    ).rejects.toThrow('fail-2');
    expect(fn).toHaveBeenCalledTimes(2);
  });

  test('is not consulted after the final attempt', async () => {
    const { sleep } = recordingSleep();
    const fn = vi.fn(async () => {
      throw new Error('down');
    });
    const shouldRetry = vi.fn(() => true);

    await expect(
      retry(fn, { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: 1, shouldRetry, sleep }),
    ).rejects.toThrow('down');
    expect(shouldRetry).toHaveBeenCalledTimes(1);
  });
});

describe('retry: option validation', () => {
  const base = { maxAttempts: 3, baseDelayMs: 10, maxDelayMs: 100 };

  test.each([
    ['maxAttempts 0', { maxAttempts: 0 }],
    ['maxAttempts negative', { maxAttempts: -1 }],
    ['maxAttempts fractional', { maxAttempts: 1.5 }],
    ['maxAttempts NaN', { maxAttempts: NaN }],
    ['maxAttempts Infinity', { maxAttempts: Infinity }],
    ['baseDelayMs negative', { baseDelayMs: -1 }],
    ['baseDelayMs NaN', { baseDelayMs: NaN }],
    ['maxDelayMs negative', { maxDelayMs: -1 }],
    ['maxDelayMs Infinity', { maxDelayMs: Infinity }],
    ['factor below 1', { factor: 0.5 }],
    ['factor NaN', { factor: NaN }],
  ])('throws RangeError before doing any work for %s', async (_label, override) => {
    const { sleep } = recordingSleep();
    const fn = vi.fn(async () => 'ok');

    expect(() => retry(fn, { ...base, ...override, sleep })).toThrow(RangeError);
    expect(fn).not.toHaveBeenCalled();
    expect(sleep).not.toHaveBeenCalled();
  });

  test('accepts zero delays and a factor of exactly 1', async () => {
    const { sleep, delays } = recordingSleep();
    const { fn } = failingThen(2);

    await expect(
      retry(fn, { maxAttempts: 3, baseDelayMs: 0, maxDelayMs: 0, factor: 1, sleep }),
    ).resolves.toBe('ok');
    expect(delays).toEqual([0, 0]);
  });
});
