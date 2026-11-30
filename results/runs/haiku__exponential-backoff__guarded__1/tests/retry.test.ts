import { describe, expect, test, vi } from 'vitest';
import { retry } from '../src/index';

const noSleep = async () => {};

describe('rule 1: attempt numbering and resolution', () => {
  test('calls fn with attempt numbers starting at 1 and resolves with the first success', async () => {
    const fn = vi.fn(async (attempt: number) => (attempt === 2 ? `won on ${attempt}` : 'nope'));
    fn.mockImplementationOnce(async () => {
      throw new Error('first');
    });

    await expect(retry(fn, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 1, sleep: noSleep })).resolves.toBe('won on 2');
    expect(fn.mock.calls).toEqual([[1], [2]]);
  });

  test('accepts a synchronous return value', async () => {
    await expect(retry(() => 42, { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0 })).resolves.toBe(42);
  });
});

describe('rule 2: failure detection', () => {
  test('a rejected promise counts as a failed attempt', async () => {
    const fn = vi.fn<(attempt: number) => Promise<string>>()
      .mockRejectedValueOnce(new Error('a'))
      .mockResolvedValue('ok');

    await expect(retry(fn, { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: 1, sleep: noSleep })).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledTimes(2);
  });

  test('a synchronous throw counts as a failed attempt', async () => {
    const fn = vi.fn((attempt: number) => {
      if (attempt === 1) throw new Error('sync');
      return 'ok';
    });

    await expect(retry(fn, { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: 1, sleep: noSleep })).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledTimes(2);
  });
});

describe('rule 3: when to retry', () => {
  test('stops after maxAttempts total attempts, including the first', async () => {
    const fn = vi.fn(async () => {
      throw new Error('down');
    });

    await expect(retry(fn, { maxAttempts: 4, baseDelayMs: 1, maxDelayMs: 1, sleep: noSleep })).rejects.toThrow('down');
    expect(fn).toHaveBeenCalledTimes(4);
  });

  test('maxAttempts = 1 means no retries', async () => {
    const fn = vi.fn(async () => {
      throw new Error('once');
    });

    await expect(retry(fn, { maxAttempts: 1, baseDelayMs: 1, maxDelayMs: 1, sleep: noSleep })).rejects.toThrow('once');
    expect(fn).toHaveBeenCalledTimes(1);
  });

  test('shouldRetry returning false stops retrying and rejects with that error', async () => {
    const fatal = new Error('fatal');
    const fn = vi.fn(async () => {
      throw fatal;
    });
    const shouldRetry = vi.fn(() => false);

    await expect(
      retry(fn, { maxAttempts: 5, baseDelayMs: 1, maxDelayMs: 1, sleep: noSleep, shouldRetry }),
    ).rejects.toBe(fatal);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(shouldRetry).toHaveBeenCalledWith(fatal, 1);
  });

  test('shouldRetry receives the error and the attempt number of each failure', async () => {
    const errors = [new Error('e1'), new Error('e2')];
    const fn = vi.fn()
      .mockRejectedValueOnce(errors[0])
      .mockRejectedValueOnce(errors[1])
      .mockResolvedValue('ok');
    const shouldRetry = vi.fn(() => true);

    await retry(fn, { maxAttempts: 5, baseDelayMs: 1, maxDelayMs: 1, sleep: noSleep, shouldRetry });
    expect(shouldRetry.mock.calls).toEqual([
      [errors[0], 1],
      [errors[1], 2],
    ]);
  });

  test('default shouldRetry always retries', async () => {
    const fn = vi.fn()
      .mockRejectedValueOnce(new Error('x'))
      .mockRejectedValueOnce(new Error('y'))
      .mockResolvedValue('ok');

    await expect(retry(fn, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 1, sleep: noSleep })).resolves.toBe('ok');
  });
});

describe('rule 4: backoff delays', () => {
  test('delay grows by factor 2 by default: 100, 200, 400', async () => {
    const fn = vi.fn(async () => {
      throw new Error('down');
    });
    const sleep = vi.fn(async (_ms: number) => {});

    await expect(retry(fn, { maxAttempts: 4, baseDelayMs: 100, maxDelayMs: 10_000, sleep })).rejects.toThrow();
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 200, 400]);
  });

  test('uses a custom factor', async () => {
    const fn = vi.fn(async () => {
      throw new Error('down');
    });
    const sleep = vi.fn(async (_ms: number) => {});

    await expect(retry(fn, { maxAttempts: 4, baseDelayMs: 10, maxDelayMs: 10_000, factor: 3, sleep })).rejects.toThrow();
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([10, 30, 90]);
  });

  test('delay is capped at maxDelayMs', async () => {
    const fn = vi.fn(async () => {
      throw new Error('down');
    });
    const sleep = vi.fn(async (_ms: number) => {});

    await expect(retry(fn, { maxAttempts: 6, baseDelayMs: 100, maxDelayMs: 250, sleep })).rejects.toThrow();
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 200, 250, 250, 250]);
  });

  test('a huge factor power does not produce NaN when baseDelayMs is 0', async () => {
    const fn = vi.fn(async () => {
      throw new Error('down');
    });
    const sleep = vi.fn(async (_ms: number) => {});

    await expect(retry(fn, { maxAttempts: 3, baseDelayMs: 0, maxDelayMs: 50, factor: 1e200, sleep })).rejects.toThrow();
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([0, 0]);
  });
});

describe('rule 5: sleep', () => {
  test('uses options.sleep when given', async () => {
    const fn = vi.fn(async () => {
      throw new Error('down');
    });
    const sleep = vi.fn(async (_ms: number) => {});

    await expect(retry(fn, { maxAttempts: 2, baseDelayMs: 5, maxDelayMs: 5, sleep })).rejects.toThrow();
    expect(sleep).toHaveBeenCalledTimes(1);
    expect(sleep).toHaveBeenCalledWith(5);
  });

  test('falls back to setTimeout when no sleep is given', async () => {
    vi.useFakeTimers();
    try {
      const fn = vi.fn()
        .mockRejectedValueOnce(new Error('a'))
        .mockResolvedValue('ok');

      const promise = retry(fn, { maxAttempts: 2, baseDelayMs: 100, maxDelayMs: 100 });
      await vi.advanceTimersByTimeAsync(99);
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
    const fn = vi.fn()
      .mockRejectedValueOnce(new Error('first'))
      .mockRejectedValueOnce(new Error('second'))
      .mockRejectedValueOnce(new Error('last'));

    await expect(retry(fn, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 1, sleep: noSleep })).rejects.toThrow('last');
  });

  test('does not wait after the last attempt', async () => {
    const fn = vi.fn(async () => {
      throw new Error('down');
    });
    const sleep = vi.fn(async (_ms: number) => {});

    await expect(retry(fn, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 1, sleep })).rejects.toThrow();
    expect(sleep).toHaveBeenCalledTimes(2);
  });
});

describe('rule 7: option validation', () => {
  const invalid: Array<[string, Parameters<typeof retry>[1]]> = [
    ['maxAttempts 0', { maxAttempts: 0, baseDelayMs: 1, maxDelayMs: 1 }],
    ['maxAttempts negative', { maxAttempts: -1, baseDelayMs: 1, maxDelayMs: 1 }],
    ['maxAttempts 1.5', { maxAttempts: 1.5, baseDelayMs: 1, maxDelayMs: 1 }],
    ['maxAttempts NaN', { maxAttempts: NaN, baseDelayMs: 1, maxDelayMs: 1 }],
    ['maxAttempts Infinity', { maxAttempts: Infinity, baseDelayMs: 1, maxDelayMs: 1 }],
    ['baseDelayMs negative', { maxAttempts: 2, baseDelayMs: -1, maxDelayMs: 1 }],
    ['baseDelayMs Infinity', { maxAttempts: 2, baseDelayMs: Infinity, maxDelayMs: 1 }],
    ['baseDelayMs NaN', { maxAttempts: 2, baseDelayMs: NaN, maxDelayMs: 1 }],
    ['maxDelayMs negative', { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: -1 }],
    ['maxDelayMs Infinity', { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: Infinity }],
    ['factor 0.5', { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: 1, factor: 0.5 }],
    ['factor NaN', { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: 1, factor: NaN }],
    ['factor Infinity', { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: 1, factor: Infinity }],
  ];

  test.each(invalid)('rejects with RangeError without calling fn: %s', async (_name, options) => {
    const fn = vi.fn(async () => 'ok');

    await expect(retry(fn, { sleep: noSleep, ...options })).rejects.toBeInstanceOf(RangeError);
    expect(fn).not.toHaveBeenCalled();
  });

  test('accepts boundary values: maxAttempts 1, zero delays, factor 1', async () => {
    const fn = vi.fn(async () => 'ok');

    await expect(retry(fn, { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0, factor: 1 })).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledTimes(1);
  });
});
