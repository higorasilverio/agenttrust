import { describe, expect, test, vi, afterEach } from 'vitest';
import { retry } from '../src/index';

const noSleep = async () => {};

afterEach(() => {
  vi.useRealTimers();
});

describe('Rule 1: call fn(attempt), resolve with first success', () => {
  test('passes attempt numbers starting at 1 and resolves with the first success', async () => {
    const fn = vi.fn(async (attempt: number) => {
      if (attempt < 3) throw new Error(`fail ${attempt}`);
      return `ok-${attempt}`;
    });

    await expect(retry(fn, { maxAttempts: 5, baseDelayMs: 1, maxDelayMs: 1, sleep: noSleep })).resolves.toBe('ok-3');
    expect(fn.mock.calls).toEqual([[1], [2], [3]]);
  });

  test('does not call fn again after a success', async () => {
    const fn = vi.fn(async () => 'done');

    await retry(fn, { maxAttempts: 5, baseDelayMs: 1, maxDelayMs: 1, sleep: noSleep });
    expect(fn).toHaveBeenCalledTimes(1);
  });

  test('accepts a synchronous return value', async () => {
    await expect(retry(() => 42, { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0 })).resolves.toBe(42);
  });
});

describe('Rule 2: failure is a rejected promise or a synchronous throw', () => {
  test('a rejected promise counts as a failed attempt', async () => {
    const fn = vi.fn(async (attempt: number) => {
      if (attempt === 1) throw new Error('async fail');
      return 'ok';
    });

    await expect(retry(fn, { maxAttempts: 2, baseDelayMs: 0, maxDelayMs: 0, sleep: noSleep })).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledTimes(2);
  });

  test('a synchronous throw counts as a failed attempt', async () => {
    const fn = vi.fn((attempt: number) => {
      if (attempt === 1) throw new Error('sync fail');
      return 'ok';
    });

    await expect(retry(fn, { maxAttempts: 2, baseDelayMs: 0, maxDelayMs: 0, sleep: noSleep })).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledTimes(2);
  });
});

describe('Rule 3: retry only when under maxAttempts and shouldRetry allows', () => {
  test('stops after maxAttempts total attempts, counting the first', async () => {
    const fn = vi.fn(async () => {
      throw new Error('down');
    });

    await expect(retry(fn, { maxAttempts: 4, baseDelayMs: 0, maxDelayMs: 0, sleep: noSleep })).rejects.toThrow('down');
    expect(fn).toHaveBeenCalledTimes(4);
  });

  test('maxAttempts of 1 means no retry', async () => {
    const fn = vi.fn(async () => {
      throw new Error('once');
    });

    await expect(retry(fn, { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0, sleep: noSleep })).rejects.toThrow('once');
    expect(fn).toHaveBeenCalledTimes(1);
  });

  test('shouldRetry returning false stops retrying immediately', async () => {
    const fn = vi.fn(async () => {
      throw new Error('fatal');
    });
    const shouldRetry = vi.fn(() => false);

    await expect(
      retry(fn, { maxAttempts: 5, baseDelayMs: 0, maxDelayMs: 0, sleep: noSleep, shouldRetry }),
    ).rejects.toThrow('fatal');
    expect(fn).toHaveBeenCalledTimes(1);
  });

  test('shouldRetry receives the error and the attempt number', async () => {
    const err = new Error('boom');
    const fn = vi.fn(async (attempt: number) => {
      if (attempt === 1) throw err;
      return 'ok';
    });
    const shouldRetry = vi.fn(() => true);

    await retry(fn, { maxAttempts: 3, baseDelayMs: 0, maxDelayMs: 0, sleep: noSleep, shouldRetry });
    expect(shouldRetry).toHaveBeenCalledTimes(1);
    expect(shouldRetry).toHaveBeenCalledWith(err, 1);
  });

  test('default shouldRetry always allows retry', async () => {
    const fn = vi.fn(async () => {
      throw new Error('x');
    });

    await expect(retry(fn, { maxAttempts: 3, baseDelayMs: 0, maxDelayMs: 0, sleep: noSleep })).rejects.toThrow('x');
    expect(fn).toHaveBeenCalledTimes(3);
  });
});

describe('Rule 4: exponential delay min(maxDelayMs, baseDelayMs * factor^(n-1))', () => {
  test('uses base, base*2, base*4 with default factor 2, capped at maxDelayMs', async () => {
    const fn = vi.fn(async () => {
      throw new Error('down');
    });
    const sleep = vi.fn(async (_ms: number) => {});

    await expect(retry(fn, { maxAttempts: 6, baseDelayMs: 100, maxDelayMs: 500, sleep })).rejects.toThrow('down');
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 200, 400, 500, 500]);
  });

  test('honors a custom factor', async () => {
    const fn = vi.fn(async () => {
      throw new Error('down');
    });
    const sleep = vi.fn(async (_ms: number) => {});

    await expect(
      retry(fn, { maxAttempts: 4, baseDelayMs: 10, maxDelayMs: 1000, factor: 3, sleep }),
    ).rejects.toThrow('down');
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([10, 30, 90]);
  });

  test('a factor of 1 gives constant delays', async () => {
    const fn = vi.fn(async () => {
      throw new Error('down');
    });
    const sleep = vi.fn(async (_ms: number) => {});

    await expect(
      retry(fn, { maxAttempts: 4, baseDelayMs: 50, maxDelayMs: 1000, factor: 1, sleep }),
    ).rejects.toThrow('down');
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([50, 50, 50]);
  });
});

describe('Rule 5: wait via options.sleep, else setTimeout', () => {
  test('calls options.sleep with the delay and never touches setTimeout', async () => {
    const setTimeoutSpy = vi.spyOn(globalThis, 'setTimeout');
    const fn = vi.fn(async (attempt: number) => {
      if (attempt === 1) throw new Error('once');
      return 'ok';
    });
    const sleep = vi.fn(async (_ms: number) => {});

    await expect(retry(fn, { maxAttempts: 2, baseDelayMs: 25, maxDelayMs: 100, sleep })).resolves.toBe('ok');
    expect(sleep).toHaveBeenCalledWith(25);
    expect(setTimeoutSpy).not.toHaveBeenCalled();
    setTimeoutSpy.mockRestore();
  });

  test('without options.sleep, waits with setTimeout', async () => {
    vi.useFakeTimers();
    const fn = vi.fn(async (attempt: number) => {
      if (attempt === 1) throw new Error('once');
      return 'ok';
    });

    const promise = retry(fn, { maxAttempts: 2, baseDelayMs: 100, maxDelayMs: 1000 });
    let settled = false;
    promise.then(() => {
      settled = true;
    });

    await vi.advanceTimersByTimeAsync(99);
    expect(settled).toBe(false);
    expect(fn).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(1);
    await expect(promise).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledTimes(2);
  });
});

describe('Rule 6: reject with the last error, no wait after the last attempt', () => {
  test('rejects with the error of the last attempt', async () => {
    const fn = vi.fn(async (attempt: number) => {
      throw new Error(`attempt ${attempt}`);
    });

    await expect(retry(fn, { maxAttempts: 3, baseDelayMs: 0, maxDelayMs: 0, sleep: noSleep })).rejects.toThrow(
      'attempt 3',
    );
  });

  test('does not sleep after the final failed attempt', async () => {
    const fn = vi.fn(async () => {
      throw new Error('down');
    });
    const sleep = vi.fn(async (_ms: number) => {});

    await expect(retry(fn, { maxAttempts: 3, baseDelayMs: 10, maxDelayMs: 100, sleep })).rejects.toThrow('down');
    // Two waits between three attempts; none after the last.
    expect(sleep).toHaveBeenCalledTimes(2);
  });

  test('does not sleep when shouldRetry says stop', async () => {
    const fn = vi.fn(async () => {
      throw new Error('fatal');
    });
    const sleep = vi.fn(async (_ms: number) => {});

    await expect(
      retry(fn, { maxAttempts: 5, baseDelayMs: 10, maxDelayMs: 100, sleep, shouldRetry: () => false }),
    ).rejects.toThrow('fatal');
    expect(sleep).not.toHaveBeenCalled();
  });
});

describe('Rule 7: option validation rejects with RangeError before any attempt', () => {
  const base = { baseDelayMs: 10, maxDelayMs: 100, sleep: noSleep };

  test.each([
    ['maxAttempts is 0', { maxAttempts: 0 }],
    ['maxAttempts is negative', { maxAttempts: -1 }],
    ['maxAttempts is fractional', { maxAttempts: 1.5 }],
    ['maxAttempts is NaN', { maxAttempts: NaN }],
    ['maxAttempts is Infinity', { maxAttempts: Infinity }],
    ['baseDelayMs is negative', { maxAttempts: 3, baseDelayMs: -1 }],
    ['baseDelayMs is Infinity', { maxAttempts: 3, baseDelayMs: Infinity }],
    ['baseDelayMs is NaN', { maxAttempts: 3, baseDelayMs: NaN }],
    ['maxDelayMs is negative', { maxAttempts: 3, maxDelayMs: -5 }],
    ['maxDelayMs is Infinity', { maxAttempts: 3, maxDelayMs: Infinity }],
    ['factor is less than 1', { maxAttempts: 3, factor: 0.5 }],
    ['factor is Infinity', { maxAttempts: 3, factor: Infinity }],
    ['factor is NaN', { maxAttempts: 3, factor: NaN }],
  ])('rejects with RangeError when %s, and never calls fn', async (_label, override) => {
    const fn = vi.fn(async () => 'ok');

    await expect(retry(fn, { ...base, ...override } as Parameters<typeof retry>[1])).rejects.toBeInstanceOf(
      RangeError,
    );
    expect(fn).not.toHaveBeenCalled();
  });

  test('valid edge values are accepted: zero delays and factor exactly 1', async () => {
    const fn = vi.fn(async () => 'ok');

    await expect(
      retry(fn, { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0, factor: 1, sleep: noSleep }),
    ).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledTimes(1);
  });
});
