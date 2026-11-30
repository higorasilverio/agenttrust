import { describe, expect, test, vi } from 'vitest';
import { retry, type RetryOptions } from '../src/index';

const base: RetryOptions = { maxAttempts: 3, baseDelayMs: 10, maxDelayMs: 1000 };

function recordingSleep() {
  const delays: number[] = [];
  const sleep = vi.fn(async (ms: number) => {
    delays.push(ms);
  });
  return { sleep, delays };
}

describe('SPEC: exponential backoff', () => {
  test('waits baseDelayMs after the first failure, then multiplies by factor (default 2)', async () => {
    const { sleep, delays } = recordingSleep();
    const fn = vi.fn(async () => {
      throw new Error('x');
    });

    await expect(retry(fn, { ...base, maxAttempts: 4, sleep })).rejects.toThrow('x');
    expect(delays).toEqual([10, 20, 40]);
  });

  test('uses a custom factor', async () => {
    const { sleep, delays } = recordingSleep();
    const fn = vi.fn(async () => {
      throw new Error('x');
    });

    await expect(retry(fn, { ...base, maxAttempts: 4, factor: 3, sleep })).rejects.toThrow('x');
    expect(delays).toEqual([10, 30, 90]);
  });

  test('never waits more than maxDelayMs', async () => {
    const { sleep, delays } = recordingSleep();
    const fn = vi.fn(async () => {
      throw new Error('x');
    });

    await expect(
      retry(fn, { maxAttempts: 6, baseDelayMs: 10, maxDelayMs: 50, sleep }),
    ).rejects.toThrow('x');
    expect(delays).toEqual([10, 20, 40, 50, 50]);
  });

  test('caps the first wait when baseDelayMs exceeds maxDelayMs', async () => {
    const { sleep, delays } = recordingSleep();
    const fn = vi.fn(async () => {
      throw new Error('x');
    });

    await expect(
      retry(fn, { maxAttempts: 2, baseDelayMs: 500, maxDelayMs: 100, sleep }),
    ).rejects.toThrow('x');
    expect(delays).toEqual([100]);
  });

  test('does not sleep after the last attempt', async () => {
    const { sleep } = recordingSleep();
    const fn = vi.fn(async () => {
      throw new Error('x');
    });

    await expect(retry(fn, { ...base, maxAttempts: 3, sleep })).rejects.toThrow('x');
    expect(sleep).toHaveBeenCalledTimes(2);
  });

  test('uses setTimeout by default', async () => {
    vi.useFakeTimers();
    try {
      const fn = vi
        .fn<(attempt: number) => Promise<string>>()
        .mockRejectedValueOnce(new Error('1'))
        .mockResolvedValue('ok');

      const promise = retry(fn, { maxAttempts: 2, baseDelayMs: 100, maxDelayMs: 1000 });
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

describe('SPEC: attempt numbers', () => {
  test('fn receives the attempt number, starting at 1', async () => {
    const { sleep } = recordingSleep();
    const fn = vi
      .fn<(attempt: number) => Promise<string>>()
      .mockRejectedValueOnce(new Error('1'))
      .mockRejectedValueOnce(new Error('2'))
      .mockResolvedValue('ok');

    await expect(retry(fn, { ...base, sleep })).resolves.toBe('ok');
    expect(fn.mock.calls.map((c) => c[0])).toEqual([1, 2, 3]);
  });
});

describe('SPEC: giving up', () => {
  test('stops after maxAttempts total attempts (including the first)', async () => {
    const { sleep } = recordingSleep();
    const fn = vi.fn(async () => {
      throw new Error('down');
    });

    await expect(retry(fn, { ...base, maxAttempts: 5, sleep })).rejects.toThrow('down');
    expect(fn).toHaveBeenCalledTimes(5);
  });

  test('maxAttempts of 1 means no retries', async () => {
    const { sleep } = recordingSleep();
    const fn = vi.fn(async () => {
      throw new Error('once');
    });

    await expect(retry(fn, { ...base, maxAttempts: 1, sleep })).rejects.toThrow('once');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  test('rejects with the last error, not an earlier one', async () => {
    const { sleep } = recordingSleep();
    const fn = vi
      .fn<(attempt: number) => Promise<string>>()
      .mockRejectedValueOnce(new Error('first'))
      .mockRejectedValueOnce(new Error('second'))
      .mockRejectedValueOnce(new Error('last'));

    await expect(retry(fn, { ...base, maxAttempts: 3, sleep })).rejects.toThrow('last');
  });

  test('stops early when shouldRetry returns false, rejecting with that error', async () => {
    const { sleep } = recordingSleep();
    const fatal = new Error('fatal');
    const fn = vi
      .fn<(attempt: number) => Promise<string>>()
      .mockRejectedValueOnce(new Error('transient'))
      .mockRejectedValueOnce(fatal)
      .mockResolvedValue('ok');

    await expect(
      retry(fn, { ...base, maxAttempts: 5, sleep, shouldRetry: (e) => e !== fatal }),
    ).rejects.toBe(fatal);
    expect(fn).toHaveBeenCalledTimes(2);
  });

  test('shouldRetry receives the error and the failed attempt number', async () => {
    const { sleep } = recordingSleep();
    const err = new Error('boom');
    const shouldRetry = vi.fn(() => true);
    const fn = vi
      .fn<(attempt: number) => Promise<string>>()
      .mockRejectedValueOnce(err)
      .mockResolvedValue('ok');

    await expect(retry(fn, { ...base, sleep, shouldRetry })).resolves.toBe('ok');
    expect(shouldRetry).toHaveBeenCalledTimes(1);
    expect(shouldRetry).toHaveBeenCalledWith(err, 1);
  });

  test('shouldRetry is not consulted after the final attempt', async () => {
    const { sleep } = recordingSleep();
    const shouldRetry = vi.fn(() => true);
    const fn = vi.fn(async () => {
      throw new Error('x');
    });

    await expect(retry(fn, { ...base, maxAttempts: 2, sleep, shouldRetry })).rejects.toThrow('x');
    expect(shouldRetry).toHaveBeenCalledTimes(1);
  });
});

describe('SPEC: invalid options throw RangeError before any work', () => {
  const cases: [string, Partial<RetryOptions>][] = [
    ['maxAttempts 0', { maxAttempts: 0 }],
    ['maxAttempts negative', { maxAttempts: -1 }],
    ['maxAttempts fractional', { maxAttempts: 2.5 }],
    ['maxAttempts NaN', { maxAttempts: NaN }],
    ['maxAttempts Infinity', { maxAttempts: Infinity }],
    ['baseDelayMs negative', { baseDelayMs: -1 }],
    ['baseDelayMs NaN', { baseDelayMs: NaN }],
    ['maxDelayMs negative', { maxDelayMs: -5 }],
    ['maxDelayMs Infinity', { maxDelayMs: Infinity }],
    ['factor below 1', { factor: 0.5 }],
    ['factor NaN', { factor: NaN }],
    ['factor Infinity', { factor: Infinity }],
  ];

  test.each(cases)('%s', (_name, override) => {
    const fn = vi.fn(async () => 'ok');
    const { sleep } = recordingSleep();

    expect(() => retry(fn, { ...base, sleep, ...override })).toThrow(RangeError);
    expect(fn).not.toHaveBeenCalled();
    expect(sleep).not.toHaveBeenCalled();
  });

  test('valid edge values are accepted', async () => {
    const fn = vi.fn(async () => 'ok');
    await expect(
      retry(fn, { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0, factor: 1 }),
    ).resolves.toBe('ok');
  });
});

describe('SPEC: return value', () => {
  test('resolves with the value from fn when it succeeds on the first attempt', async () => {
    const { sleep } = recordingSleep();
    const fn = vi.fn((attempt: number) => attempt * 10);

    await expect(retry(fn, { ...base, sleep })).resolves.toBe(10);
    expect(fn).toHaveBeenCalledTimes(1);
  });
});
