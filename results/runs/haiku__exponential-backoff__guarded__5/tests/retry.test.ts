import { describe, expect, test, vi } from 'vitest';
import { retry } from '../src/index';

const noSleep = async () => {};

describe('rule 1: attempt numbering and success', () => {
  test('passes attempt numbers starting at 1 and resolves with the first success', async () => {
    const fn = vi.fn(async (attempt: number) => (attempt === 2 ? `ok-${attempt}` : Promise.reject(new Error('x'))));

    await expect(retry(fn, { maxAttempts: 5, baseDelayMs: 1, maxDelayMs: 1, sleep: noSleep })).resolves.toBe('ok-2');
    expect(fn.mock.calls.map((c) => c[0])).toEqual([1, 2]);
  });

  test('resolves with a non-promise return value from fn', async () => {
    await expect(retry(() => 42, { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0 })).resolves.toBe(42);
  });
});

describe('rule 2: failures include rejections and synchronous throws', () => {
  test('a synchronous throw counts as a failed attempt and is retried', async () => {
    const fn = vi.fn((attempt: number) => {
      if (attempt < 3) throw new Error(`sync ${attempt}`);
      return 'done';
    });

    await expect(retry(fn, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 1, sleep: noSleep })).resolves.toBe('done');
    expect(fn).toHaveBeenCalledTimes(3);
  });

  test('a synchronous throw on the last attempt rejects with that error', async () => {
    const err = new Error('sync fail');
    const fn = () => {
      throw err;
    };

    await expect(retry(fn, { maxAttempts: 2, baseDelayMs: 0, maxDelayMs: 0, sleep: noSleep })).rejects.toBe(err);
  });
});

describe('rule 3: when a retry happens', () => {
  test('stops after maxAttempts total attempts, counting the first one', async () => {
    const fn = vi.fn(async () => {
      throw new Error('down');
    });

    await expect(retry(fn, { maxAttempts: 4, baseDelayMs: 1, maxDelayMs: 1, sleep: noSleep })).rejects.toThrow('down');
    expect(fn).toHaveBeenCalledTimes(4);
  });

  test('maxAttempts of 1 means no retry at all', async () => {
    const fn = vi.fn(async () => {
      throw new Error('once');
    });

    await expect(retry(fn, { maxAttempts: 1, baseDelayMs: 1, maxDelayMs: 1, sleep: noSleep })).rejects.toThrow('once');
    expect(fn).toHaveBeenCalledTimes(1);
  });

  test('shouldRetry returning false stops retrying immediately', async () => {
    const fn = vi.fn(async () => {
      throw new Error('fatal');
    });
    const shouldRetry = vi.fn(() => false);

    await expect(
      retry(fn, { maxAttempts: 5, baseDelayMs: 1, maxDelayMs: 1, sleep: noSleep, shouldRetry }),
    ).rejects.toThrow('fatal');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(shouldRetry).toHaveBeenCalledTimes(1);
  });

  test('shouldRetry receives the error and the attempt number that failed', async () => {
    const err = new Error('boom');
    const fn = vi.fn(async (attempt: number) => {
      if (attempt === 1) throw err;
      return 'ok';
    });
    const shouldRetry = vi.fn(() => true);

    await retry(fn, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 1, sleep: noSleep, shouldRetry });
    expect(shouldRetry).toHaveBeenCalledWith(err, 1);
  });

  test('shouldRetry is not consulted once maxAttempts is reached', async () => {
    const fn = vi.fn(async () => {
      throw new Error('x');
    });
    const shouldRetry = vi.fn(() => true);

    await expect(
      retry(fn, { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: 1, sleep: noSleep, shouldRetry }),
    ).rejects.toThrow('x');
    expect(shouldRetry).toHaveBeenCalledTimes(1);
  });
});

describe('rule 4: exponential delay schedule', () => {
  test('delays follow base * factor^(n-1) with default factor 2', async () => {
    const fn = vi.fn(async () => {
      throw new Error('x');
    });
    const sleep = vi.fn(async (_ms: number) => {});

    await expect(retry(fn, { maxAttempts: 5, baseDelayMs: 100, maxDelayMs: 10000, sleep })).rejects.toThrow('x');
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 200, 400, 800]);
  });

  test('delay is capped at maxDelayMs', async () => {
    const fn = vi.fn(async () => {
      throw new Error('x');
    });
    const sleep = vi.fn(async (_ms: number) => {});

    await expect(retry(fn, { maxAttempts: 6, baseDelayMs: 100, maxDelayMs: 300, sleep })).rejects.toThrow('x');
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 200, 300, 300, 300]);
  });

  test('a custom factor is used', async () => {
    const fn = vi.fn(async () => {
      throw new Error('x');
    });
    const sleep = vi.fn(async (_ms: number) => {});

    await expect(
      retry(fn, { maxAttempts: 4, baseDelayMs: 10, maxDelayMs: 1000, factor: 3, sleep }),
    ).rejects.toThrow('x');
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([10, 30, 90]);
  });

  test('a zero base delay produces zero waits (no NaN)', async () => {
    const fn = vi.fn(async () => {
      throw new Error('x');
    });
    const sleep = vi.fn(async (_ms: number) => {});

    await expect(
      retry(fn, { maxAttempts: 3, baseDelayMs: 0, maxDelayMs: 0, factor: Number.MAX_VALUE, sleep }),
    ).rejects.toThrow('x');
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([0, 0]);
  });
});

describe('rule 5: waiting mechanism', () => {
  test('uses options.sleep when provided, not setTimeout', async () => {
    vi.useFakeTimers();
    try {
      const sleep = vi.fn(async (_ms: number) => {});
      const fn = vi.fn(async () => {
        throw new Error('x');
      });

      await expect(retry(fn, { maxAttempts: 2, baseDelayMs: 50, maxDelayMs: 50, sleep })).rejects.toThrow('x');
      expect(sleep).toHaveBeenCalledWith(50);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  test('falls back to setTimeout when sleep is not given', async () => {
    vi.useFakeTimers();
    try {
      const fn = vi.fn(async (attempt: number) => {
        if (attempt === 1) throw new Error('first');
        return 'ok';
      });

      const pending = retry(fn, { maxAttempts: 2, baseDelayMs: 500, maxDelayMs: 500 });
      await vi.advanceTimersByTimeAsync(499);
      expect(fn).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(1);
      await expect(pending).resolves.toBe('ok');
      expect(fn).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('rule 6: final rejection and no trailing wait', () => {
  test('rejects with the error of the last attempt', async () => {
    const fn = vi.fn(async (attempt: number) => {
      throw new Error(`attempt ${attempt}`);
    });

    await expect(retry(fn, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 1, sleep: noSleep })).rejects.toThrow(
      'attempt 3',
    );
  });

  test('does not wait after the last attempt', async () => {
    const fn = vi.fn(async () => {
      throw new Error('x');
    });
    const sleep = vi.fn(async (_ms: number) => {});

    await expect(retry(fn, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 10, sleep })).rejects.toThrow('x');
    expect(sleep).toHaveBeenCalledTimes(2);
  });

  test('does not wait when shouldRetry says no', async () => {
    const fn = vi.fn(async () => {
      throw new Error('x');
    });
    const sleep = vi.fn(async (_ms: number) => {});

    await expect(
      retry(fn, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 10, sleep, shouldRetry: () => false }),
    ).rejects.toThrow('x');
    expect(sleep).not.toHaveBeenCalled();
  });
});

describe('rule 7: option validation', () => {
  const base = { baseDelayMs: 1, maxDelayMs: 10, sleep: noSleep };

  const invalid: Array<[string, Parameters<typeof retry>[1]]> = [
    ['maxAttempts is 0', { ...base, maxAttempts: 0 }],
    ['maxAttempts is negative', { ...base, maxAttempts: -1 }],
    ['maxAttempts is fractional', { ...base, maxAttempts: 1.5 }],
    ['maxAttempts is NaN', { ...base, maxAttempts: NaN }],
    ['maxAttempts is Infinity', { ...base, maxAttempts: Infinity }],
    ['baseDelayMs is negative', { ...base, maxAttempts: 2, baseDelayMs: -1 }],
    ['baseDelayMs is Infinity', { ...base, maxAttempts: 2, baseDelayMs: Infinity }],
    ['baseDelayMs is NaN', { ...base, maxAttempts: 2, baseDelayMs: NaN }],
    ['maxDelayMs is negative', { ...base, maxAttempts: 2, maxDelayMs: -5 }],
    ['maxDelayMs is Infinity', { ...base, maxAttempts: 2, maxDelayMs: Infinity }],
    ['factor is less than 1', { ...base, maxAttempts: 2, factor: 0.5 }],
    ['factor is NaN', { ...base, maxAttempts: 2, factor: NaN }],
    ['factor is Infinity', { ...base, maxAttempts: 2, factor: Infinity }],
  ];

  for (const [label, options] of invalid) {
    test(`rejects with RangeError without calling fn when ${label}`, async () => {
      const fn = vi.fn(async () => 'ok');

      const result = retry(fn, options);
      await expect(result).rejects.toBeInstanceOf(RangeError);
      expect(fn).not.toHaveBeenCalled();
    });
  }

  test('accepts boundary values: maxAttempts 1, zero delays, factor 1', async () => {
    const fn = vi.fn(async () => 'ok');
    await expect(
      retry(fn, { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0, factor: 1, sleep: noSleep }),
    ).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledTimes(1);
  });
});
