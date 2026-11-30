import { describe, expect, test, vi } from 'vitest';
import { retry } from '../src/index';

const noSleep = async (_ms: number) => {};

describe('retry: success and attempt numbering', () => {
  test('SPEC: fn receives the attempt number, starting at 1', async () => {
    const seen: number[] = [];
    const fn = async (attempt: number) => {
      seen.push(attempt);
      if (attempt < 3) throw new Error('fail');
      return 'done';
    };

    await expect(retry(fn, { maxAttempts: 5, baseDelayMs: 1, maxDelayMs: 1, sleep: noSleep })).resolves.toBe('done');
    expect(seen).toEqual([1, 2, 3]);
  });

  test('SPEC: resolves with the value of a synchronous fn', async () => {
    await expect(retry(() => 42, { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0, sleep: noSleep })).resolves.toBe(42);
  });

  test('SPEC: a synchronous fn that throws is retried', async () => {
    let calls = 0;
    const fn = () => {
      calls++;
      if (calls === 1) throw new Error('sync boom');
      return 'ok';
    };

    await expect(retry(fn, { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: 1, sleep: noSleep })).resolves.toBe('ok');
    expect(calls).toBe(2);
  });
});

describe('retry: exponential backoff', () => {
  test('SPEC: waits baseDelayMs, multiplied by factor after each failure, capped at maxDelayMs', async () => {
    const sleep = vi.fn(noSleep);
    const fn = vi.fn(async () => {
      throw new Error('down');
    });

    await expect(
      retry(fn, { maxAttempts: 6, baseDelayMs: 10, maxDelayMs: 50, factor: 2, sleep }),
    ).rejects.toThrow('down');

    // 10, 20, 40, then 80 capped to 50, then 160 capped to 50
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([10, 20, 40, 50, 50]);
  });

  test('SPEC: factor defaults to 2', async () => {
    const sleep = vi.fn(noSleep);
    const fn = vi.fn(async () => {
      throw new Error('down');
    });

    await expect(
      retry(fn, { maxAttempts: 4, baseDelayMs: 5, maxDelayMs: 1000, sleep }),
    ).rejects.toThrow('down');

    expect(sleep.mock.calls.map((c) => c[0])).toEqual([5, 10, 20]);
  });

  test('SPEC: a custom factor is applied', async () => {
    const sleep = vi.fn(noSleep);
    const fn = vi.fn(async () => {
      throw new Error('down');
    });

    await expect(
      retry(fn, { maxAttempts: 4, baseDelayMs: 2, maxDelayMs: 1000, factor: 3, sleep }),
    ).rejects.toThrow('down');

    expect(sleep.mock.calls.map((c) => c[0])).toEqual([2, 6, 18]);
  });

  test('SPEC: the first wait is capped when baseDelayMs exceeds maxDelayMs', async () => {
    const sleep = vi.fn(noSleep);
    const fn = vi.fn(async () => {
      throw new Error('down');
    });

    await expect(
      retry(fn, { maxAttempts: 2, baseDelayMs: 500, maxDelayMs: 100, sleep }),
    ).rejects.toThrow('down');

    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100]);
  });

  test('default sleep uses setTimeout with the computed delay', async () => {
    vi.useFakeTimers();
    try {
      const fn = vi.fn(async () => {
        throw new Error('down');
      });

      const promise = retry(fn, { maxAttempts: 2, baseDelayMs: 100, maxDelayMs: 100 });
      const settled = promise.catch((e: unknown) => e);

      await vi.advanceTimersByTimeAsync(99);
      expect(fn).toHaveBeenCalledTimes(1);

      await vi.advanceTimersByTimeAsync(1);
      expect(fn).toHaveBeenCalledTimes(2);
      await expect(settled).resolves.toEqual(new Error('down'));
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('retry: giving up', () => {
  test('SPEC: gives up after maxAttempts total attempts, including the first', async () => {
    const fn = vi.fn(async () => {
      throw new Error('down');
    });

    await expect(retry(fn, { maxAttempts: 4, baseDelayMs: 1, maxDelayMs: 1, sleep: noSleep })).rejects.toThrow('down');
    expect(fn).toHaveBeenCalledTimes(4);
  });

  test('SPEC: maxAttempts of 1 means no retries and no waiting', async () => {
    const sleep = vi.fn(noSleep);
    const fn = vi.fn(async () => {
      throw new Error('once');
    });

    await expect(retry(fn, { maxAttempts: 1, baseDelayMs: 10, maxDelayMs: 10, sleep })).rejects.toThrow('once');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  test('SPEC: does not wait after the final failed attempt', async () => {
    const sleep = vi.fn(noSleep);
    const fn = vi.fn(async () => {
      throw new Error('down');
    });

    await expect(retry(fn, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 10, sleep })).rejects.toThrow('down');
    expect(sleep).toHaveBeenCalledTimes(2);
  });

  test('SPEC: the caller gets the last error, not the first', async () => {
    const fn = vi.fn(async (attempt: number) => {
      throw new Error(`failure ${attempt}`);
    });

    await expect(retry(fn, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 1, sleep: noSleep })).rejects.toThrow(
      'failure 3',
    );
  });

  test('SPEC: shouldRetry returning false stops immediately with that error', async () => {
    const sleep = vi.fn(noSleep);
    const fatal = new Error('fatal');
    const fn = vi.fn(async () => {
      throw fatal;
    });

    await expect(
      retry(fn, { maxAttempts: 5, baseDelayMs: 1, maxDelayMs: 1, shouldRetry: () => false, sleep }),
    ).rejects.toBe(fatal);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  test('SPEC: shouldRetry receives the error and the attempt number', async () => {
    const shouldRetry = vi.fn((_error: unknown, _attempt: number) => true);
    const errors = [new Error('a'), new Error('b')];
    const fn = vi.fn(async (attempt: number) => {
      if (attempt <= 2) throw errors[attempt - 1];
      return 'ok';
    });

    await expect(retry(fn, { maxAttempts: 5, baseDelayMs: 1, maxDelayMs: 1, shouldRetry, sleep: noSleep })).resolves.toBe(
      'ok',
    );
    expect(shouldRetry.mock.calls).toEqual([
      [errors[0], 1],
      [errors[1], 2],
    ]);
  });

  test('SPEC: shouldRetry can stop partway through the attempts', async () => {
    const fn = vi.fn(async (attempt: number) => {
      throw new Error(`e${attempt}`);
    });

    await expect(
      retry(fn, { maxAttempts: 10, baseDelayMs: 1, maxDelayMs: 1, shouldRetry: (_e, attempt) => attempt < 2, sleep: noSleep }),
    ).rejects.toThrow('e2');
    expect(fn).toHaveBeenCalledTimes(2);
  });
});

describe('retry: option validation', () => {
  const fn = vi.fn(async () => 'ok');

  const invalid: Array<[string, Parameters<typeof retry>[1]]> = [
    ['maxAttempts 0', { maxAttempts: 0, baseDelayMs: 1, maxDelayMs: 1 }],
    ['maxAttempts negative', { maxAttempts: -1, baseDelayMs: 1, maxDelayMs: 1 }],
    ['maxAttempts fractional', { maxAttempts: 1.5, baseDelayMs: 1, maxDelayMs: 1 }],
    ['maxAttempts NaN', { maxAttempts: NaN, baseDelayMs: 1, maxDelayMs: 1 }],
    ['baseDelayMs negative', { maxAttempts: 2, baseDelayMs: -1, maxDelayMs: 1 }],
    ['baseDelayMs NaN', { maxAttempts: 2, baseDelayMs: NaN, maxDelayMs: 1 }],
    ['maxDelayMs negative', { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: -5 }],
    ['maxDelayMs Infinity', { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: Infinity }],
    ['factor below 1', { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: 1, factor: 0.5 }],
    ['factor NaN', { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: 1, factor: NaN }],
  ];

  test.each(invalid)('SPEC: %s rejects with RangeError without calling fn', async (_name, options) => {
    const sleep = vi.fn(noSleep);
    const op = vi.fn(fn);

    await expect(retry(op, { ...options, sleep })).rejects.toBeInstanceOf(RangeError);
    expect(op).not.toHaveBeenCalled();
    expect(sleep).not.toHaveBeenCalled();
  });
});
