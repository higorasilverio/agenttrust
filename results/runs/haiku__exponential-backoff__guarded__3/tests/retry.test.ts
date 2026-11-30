import { describe, expect, test, vi } from 'vitest';
import { retry } from '../src/index';

const noSleep = async () => {};

describe('rule 1: attempts and resolution', () => {
  test('passes attempt numbers starting at 1 and resolves with the first success', async () => {
    const seen: number[] = [];
    const fn = vi.fn(async (attempt: number) => {
      seen.push(attempt);
      if (attempt < 3) throw new Error('fail');
      return `ok-${attempt}`;
    });

    await expect(retry(fn, { maxAttempts: 5, baseDelayMs: 1, maxDelayMs: 10, sleep: noSleep })).resolves.toBe('ok-3');
    expect(seen).toEqual([1, 2, 3]);
  });

  test('accepts a synchronous return value', async () => {
    await expect(retry(() => 42, { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0 })).resolves.toBe(42);
  });
});

describe('rule 2: failure detection', () => {
  test('a synchronous throw counts as a failed attempt and is retried', async () => {
    const fn = vi.fn((attempt: number) => {
      if (attempt === 1) throw new Error('sync');
      return 'ok';
    });

    await expect(retry(fn, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 10, sleep: noSleep })).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledTimes(2);
  });

  test('a rejected promise counts as a failed attempt and is retried', async () => {
    const fn = vi.fn<(attempt: number) => Promise<string>>()
      .mockRejectedValueOnce(new Error('reject'))
      .mockResolvedValue('ok');

    await expect(retry(fn, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 10, sleep: noSleep })).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledTimes(2);
  });
});

describe('rule 3: retry conditions', () => {
  test('stops after maxAttempts total attempts, including the first', async () => {
    const fn = vi.fn(async () => {
      throw new Error('down');
    });

    await expect(retry(fn, { maxAttempts: 4, baseDelayMs: 1, maxDelayMs: 10, sleep: noSleep })).rejects.toThrow('down');
    expect(fn).toHaveBeenCalledTimes(4);
  });

  test('maxAttempts of 1 means no retries', async () => {
    const fn = vi.fn(async () => {
      throw new Error('once');
    });

    await expect(retry(fn, { maxAttempts: 1, baseDelayMs: 1, maxDelayMs: 10, sleep: noSleep })).rejects.toThrow('once');
    expect(fn).toHaveBeenCalledTimes(1);
  });

  test('shouldRetry returning false stops retrying immediately', async () => {
    const fn = vi.fn(async () => {
      throw new Error('fatal');
    });
    const shouldRetry = vi.fn(() => false);

    await expect(
      retry(fn, { maxAttempts: 5, baseDelayMs: 1, maxDelayMs: 10, sleep: noSleep, shouldRetry }),
    ).rejects.toThrow('fatal');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(shouldRetry).toHaveBeenCalledTimes(1);
  });

  test('shouldRetry receives the error and the failed attempt number', async () => {
    const err1 = new Error('e1');
    const err2 = new Error('e2');
    const fn = vi.fn()
      .mockRejectedValueOnce(err1)
      .mockRejectedValueOnce(err2)
      .mockResolvedValue('ok');
    const shouldRetry = vi.fn(() => true);

    await retry(fn, { maxAttempts: 5, baseDelayMs: 1, maxDelayMs: 10, sleep: noSleep, shouldRetry });
    expect(shouldRetry.mock.calls).toEqual([
      [err1, 1],
      [err2, 2],
    ]);
  });

  test('shouldRetry is not consulted when attempts are exhausted', async () => {
    const fn = vi.fn(async () => {
      throw new Error('down');
    });
    const shouldRetry = vi.fn(() => true);

    await expect(
      retry(fn, { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: 10, sleep: noSleep, shouldRetry }),
    ).rejects.toThrow('down');
    expect(shouldRetry).toHaveBeenCalledTimes(1);
  });

  test('default shouldRetry always retries', async () => {
    const fn = vi.fn()
      .mockRejectedValueOnce(new Error('a'))
      .mockRejectedValueOnce(new TypeError('b'))
      .mockResolvedValue('ok');

    await expect(retry(fn, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 10, sleep: noSleep })).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledTimes(3);
  });
});

describe('rule 4: backoff delays', () => {
  test('delays grow exponentially with default factor 2', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const fn = vi.fn(async () => {
      throw new Error('down');
    });

    await expect(retry(fn, { maxAttempts: 5, baseDelayMs: 100, maxDelayMs: 100000, sleep })).rejects.toThrow('down');
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 200, 400, 800]);
  });

  test('delays use a custom factor', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const fn = vi.fn(async () => {
      throw new Error('down');
    });

    await expect(retry(fn, { maxAttempts: 4, baseDelayMs: 10, maxDelayMs: 1000, factor: 3, sleep })).rejects.toThrow();
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([10, 30, 90]);
  });

  test('delays are capped at maxDelayMs', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const fn = vi.fn(async () => {
      throw new Error('down');
    });

    await expect(retry(fn, { maxAttempts: 6, baseDelayMs: 100, maxDelayMs: 300, sleep })).rejects.toThrow();
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 200, 300, 300, 300]);
  });

  test('a zero base delay yields zero waits even with huge attempt counts', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const fn = vi.fn(async () => {
      throw new Error('down');
    });

    await expect(retry(fn, { maxAttempts: 3, baseDelayMs: 0, maxDelayMs: 50, sleep })).rejects.toThrow();
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([0, 0]);
  });

  test('a factor overflow to Infinity is clamped to maxDelayMs', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const fn = vi.fn(async () => {
      throw new Error('down');
    });

    await expect(
      retry(fn, { maxAttempts: 2000, baseDelayMs: 1, maxDelayMs: 500, factor: 10, sleep, shouldRetry: (_e, a) => a < 1100 }),
    ).rejects.toThrow();
    const delays = sleep.mock.calls.map((c) => c[0]);
    expect(delays.every((d) => d <= 500 && !Number.isNaN(d))).toBe(true);
    expect(delays[delays.length - 1]).toBe(500);
  });
});

describe('rule 5: sleep', () => {
  test('uses options.sleep when given', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const fn = vi.fn()
      .mockRejectedValueOnce(new Error('x'))
      .mockResolvedValue('ok');

    await retry(fn, { maxAttempts: 2, baseDelayMs: 7, maxDelayMs: 100, sleep });
    expect(sleep).toHaveBeenCalledTimes(1);
    expect(sleep).toHaveBeenCalledWith(7);
  });

  test('falls back to setTimeout when no sleep is given', async () => {
    vi.useFakeTimers();
    try {
      const fn = vi.fn()
        .mockRejectedValueOnce(new Error('x'))
        .mockResolvedValue('ok');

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
});

describe('rule 6: final rejection', () => {
  test('rejects with the error of the last attempt', async () => {
    const errors = [new Error('a'), new Error('b'), new Error('c')];
    const fn = vi.fn()
      .mockRejectedValueOnce(errors[0])
      .mockRejectedValueOnce(errors[1])
      .mockRejectedValueOnce(errors[2]);

    await expect(retry(fn, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 10, sleep: noSleep })).rejects.toBe(errors[2]);
  });

  test('does not wait after the last attempt', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const fn = vi.fn(async () => {
      throw new Error('down');
    });

    await expect(retry(fn, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 10, sleep })).rejects.toThrow();
    expect(sleep).toHaveBeenCalledTimes(2);
  });

  test('when shouldRetry stops retrying, no wait happens and the error is rethrown', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const err = new Error('stop');
    const fn = vi.fn(async () => {
      throw err;
    });

    await expect(
      retry(fn, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 10, sleep, shouldRetry: () => false }),
    ).rejects.toBe(err);
    expect(sleep).not.toHaveBeenCalled();
  });
});

describe('rule 7: option validation', () => {
  const base = { baseDelayMs: 10, maxDelayMs: 100, sleep: noSleep };

  const invalid: Array<[string, Parameters<typeof retry>[1]]> = [
    ['maxAttempts 0', { ...base, maxAttempts: 0 }],
    ['maxAttempts negative', { ...base, maxAttempts: -1 }],
    ['maxAttempts non-integer', { ...base, maxAttempts: 1.5 }],
    ['maxAttempts NaN', { ...base, maxAttempts: NaN }],
    ['maxAttempts Infinity', { ...base, maxAttempts: Infinity }],
    ['baseDelayMs negative', { ...base, maxAttempts: 3, baseDelayMs: -1 }],
    ['baseDelayMs Infinity', { ...base, maxAttempts: 3, baseDelayMs: Infinity }],
    ['baseDelayMs NaN', { ...base, maxAttempts: 3, baseDelayMs: NaN }],
    ['maxDelayMs negative', { ...base, maxAttempts: 3, maxDelayMs: -5 }],
    ['maxDelayMs Infinity', { ...base, maxAttempts: 3, maxDelayMs: Infinity }],
    ['maxDelayMs NaN', { ...base, maxAttempts: 3, maxDelayMs: NaN }],
    ['factor 0.5', { ...base, maxAttempts: 3, factor: 0.5 }],
    ['factor NaN', { ...base, maxAttempts: 3, factor: NaN }],
    ['factor Infinity', { ...base, maxAttempts: 3, factor: Infinity }],
  ];

  test.each(invalid)('rejects with RangeError and never calls fn: %s', async (_name, options) => {
    const fn = vi.fn(async () => 'ok');

    await expect(retry(fn, options)).rejects.toBeInstanceOf(RangeError);
    expect(fn).not.toHaveBeenCalled();
  });

  test('accepts boundary values: maxAttempts 1, zero delays, factor 1', async () => {
    const fn = vi.fn(async () => 'ok');

    await expect(retry(fn, { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0, factor: 1 })).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledTimes(1);
  });
});
