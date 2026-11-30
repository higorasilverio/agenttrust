import { describe, expect, test, vi } from 'vitest';
import { retry } from '../src/index';

const noSleep = async () => {};

describe('Rule 1: calls fn(attempt) starting at 1 and resolves with first success', () => {
  test('passes attempt numbers 1, 2, 3 and resolves with the successful value', async () => {
    const fn = vi
      .fn<(attempt: number) => Promise<string>>()
      .mockRejectedValueOnce(new Error('a'))
      .mockRejectedValueOnce(new Error('b'))
      .mockResolvedValue('value');

    await expect(retry(fn, { maxAttempts: 5, baseDelayMs: 1, maxDelayMs: 10, sleep: noSleep })).resolves.toBe('value');
    expect(fn.mock.calls.map((c) => c[0])).toEqual([1, 2, 3]);
  });

  test('stops calling fn after the first success', async () => {
    const fn = vi.fn(async () => 1);
    await retry(fn, { maxAttempts: 5, baseDelayMs: 1, maxDelayMs: 10, sleep: noSleep });
    expect(fn).toHaveBeenCalledTimes(1);
  });

  test('accepts a synchronous return value', async () => {
    await expect(retry(() => 42, { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0 })).resolves.toBe(42);
  });
});

describe('Rule 2: failure means rejected promise or synchronous throw', () => {
  test('a synchronous throw counts as a failed attempt and is retried', async () => {
    const fn = vi.fn((attempt: number) => {
      if (attempt < 2) throw new Error('sync');
      return 'ok';
    });

    await expect(retry(fn, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 10, sleep: noSleep })).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledTimes(2);
  });

  test('a rejected promise counts as a failed attempt and is retried', async () => {
    const fn = vi.fn(async (attempt: number) => {
      if (attempt < 2) throw new Error('async');
      return 'ok';
    });

    await expect(retry(fn, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 10, sleep: noSleep })).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledTimes(2);
  });
});

describe('Rule 3: retry only when attempts remain and shouldRetry allows it', () => {
  test('makes exactly maxAttempts attempts when everything fails (maxAttempts includes the first)', async () => {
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

  test('shouldRetry receives the error and the attempt number that failed', async () => {
    const err1 = new Error('e1');
    const err2 = new Error('e2');
    const fn = vi
      .fn<(attempt: number) => Promise<string>>()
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

  test('default shouldRetry always retries', async () => {
    const fn = vi
      .fn<(attempt: number) => Promise<string>>()
      .mockRejectedValueOnce(new Error('x'))
      .mockRejectedValueOnce(new TypeError('y'))
      .mockResolvedValue('ok');

    await expect(retry(fn, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 10, sleep: noSleep })).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledTimes(3);
  });
});

describe('Rule 4: exponential delay min(maxDelayMs, baseDelayMs * factor^(n-1))', () => {
  test('with base 100 and default factor 2, delays are 100, 200, 400', async () => {
    const fn = vi.fn(async () => {
      throw new Error('down');
    });
    const sleep = vi.fn(async (_ms: number) => {});

    await expect(retry(fn, { maxAttempts: 4, baseDelayMs: 100, maxDelayMs: 10_000, sleep })).rejects.toThrow('down');
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 200, 400]);
  });

  test('delay is capped at maxDelayMs', async () => {
    const fn = vi.fn(async () => {
      throw new Error('down');
    });
    const sleep = vi.fn(async (_ms: number) => {});

    await expect(retry(fn, { maxAttempts: 6, baseDelayMs: 100, maxDelayMs: 300, sleep })).rejects.toThrow('down');
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 200, 300, 300, 300]);
  });

  test('a custom factor is used', async () => {
    const fn = vi.fn(async () => {
      throw new Error('down');
    });
    const sleep = vi.fn(async (_ms: number) => {});

    await expect(
      retry(fn, { maxAttempts: 4, baseDelayMs: 10, maxDelayMs: 10_000, factor: 3, sleep }),
    ).rejects.toThrow('down');
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([10, 30, 90]);
  });
});

describe('Rule 5: waits via options.sleep, otherwise setTimeout', () => {
  test('uses options.sleep when given and not setTimeout', async () => {
    vi.useFakeTimers();
    try {
      const spy = vi.spyOn(globalThis, 'setTimeout');
      const fn = vi
        .fn<(attempt: number) => Promise<string>>()
        .mockRejectedValueOnce(new Error('x'))
        .mockResolvedValue('ok');
      const sleep = vi.fn(async (_ms: number) => {});

      await expect(retry(fn, { maxAttempts: 3, baseDelayMs: 5, maxDelayMs: 50, sleep })).resolves.toBe('ok');
      expect(sleep).toHaveBeenCalledTimes(1);
      expect(sleep).toHaveBeenCalledWith(5);
      expect(spy).not.toHaveBeenCalled();
      spy.mockRestore();
    } finally {
      vi.useRealTimers();
    }
  });

  test('uses setTimeout when no sleep is given', async () => {
    vi.useFakeTimers();
    try {
      const spy = vi.spyOn(globalThis, 'setTimeout');
      const fn = vi
        .fn<(attempt: number) => Promise<string>>()
        .mockRejectedValueOnce(new Error('x'))
        .mockResolvedValue('ok');

      const promise = retry(fn, { maxAttempts: 3, baseDelayMs: 100, maxDelayMs: 1000 });
      // Let the first attempt fail and the timer get scheduled.
      await vi.advanceTimersByTimeAsync(0);
      expect(spy).toHaveBeenCalledWith(expect.any(Function), 100);
      await vi.advanceTimersByTimeAsync(100);
      await expect(promise).resolves.toBe('ok');
      spy.mockRestore();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('Rule 6: rejects with last error and does not wait after last attempt', () => {
  test('rejects with the error of the last attempt, not the first', async () => {
    const fn = vi
      .fn<(attempt: number) => Promise<never>>()
      .mockRejectedValueOnce(new Error('first'))
      .mockRejectedValueOnce(new Error('second'))
      .mockRejectedValueOnce(new Error('last'));

    await expect(retry(fn, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 10, sleep: noSleep })).rejects.toThrow('last');
  });

  test('does not sleep after the final failed attempt', async () => {
    const fn = vi.fn(async () => {
      throw new Error('down');
    });
    const sleep = vi.fn(async (_ms: number) => {});

    await expect(retry(fn, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 10, sleep })).rejects.toThrow('down');
    // 3 attempts -> only 2 sleeps (between attempts).
    expect(sleep).toHaveBeenCalledTimes(2);
  });

  test('does not sleep when shouldRetry stops the retry', async () => {
    const fn = vi.fn(async () => {
      throw new Error('stop');
    });
    const sleep = vi.fn(async (_ms: number) => {});

    await expect(
      retry(fn, { maxAttempts: 5, baseDelayMs: 1, maxDelayMs: 10, sleep, shouldRetry: () => false }),
    ).rejects.toThrow('stop');
    expect(sleep).not.toHaveBeenCalled();
  });

  test('rejects with a non-Error value thrown by fn, unchanged', async () => {
    const fn = vi.fn(async () => {
      throw 'plain-string';
    });

    await expect(retry(fn, { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0 })).rejects.toBe('plain-string');
  });
});

describe('Rule 7: option validation rejects with RangeError before any attempt', () => {
  const base = { baseDelayMs: 10, maxDelayMs: 100, sleep: noSleep };

  const invalid: Array<[string, Parameters<typeof retry>[1]]> = [
    ['maxAttempts 0', { ...base, maxAttempts: 0 }],
    ['maxAttempts negative', { ...base, maxAttempts: -1 }],
    ['maxAttempts non-integer', { ...base, maxAttempts: 2.5 }],
    ['maxAttempts NaN', { ...base, maxAttempts: NaN }],
    ['maxAttempts Infinity', { ...base, maxAttempts: Infinity }],
    ['baseDelayMs negative', { ...base, maxAttempts: 3, baseDelayMs: -1 }],
    ['baseDelayMs NaN', { ...base, maxAttempts: 3, baseDelayMs: NaN }],
    ['baseDelayMs Infinity', { ...base, maxAttempts: 3, baseDelayMs: Infinity }],
    ['maxDelayMs negative', { ...base, maxAttempts: 3, maxDelayMs: -1 }],
    ['maxDelayMs Infinity', { ...base, maxAttempts: 3, maxDelayMs: Infinity }],
    ['factor 0.5', { ...base, maxAttempts: 3, factor: 0.5 }],
    ['factor NaN', { ...base, maxAttempts: 3, factor: NaN }],
    ['factor Infinity', { ...base, maxAttempts: 3, factor: Infinity }],
  ];

  test.each(invalid)('%s rejects with RangeError and never calls fn', async (_label, options) => {
    const fn = vi.fn(async () => 'ok');

    await expect(retry(fn, options)).rejects.toBeInstanceOf(RangeError);
    expect(fn).not.toHaveBeenCalled();
  });

  test('valid boundary values are accepted (maxAttempts 1, baseDelayMs 0, factor 1)', async () => {
    const fn = vi.fn(async () => 'ok');

    await expect(
      retry(fn, { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0, factor: 1 }),
    ).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledTimes(1);
  });
});
