import { describe, it, expect, vi } from 'vitest';
import { retry, type RetryOptions } from '../src/index';

/** A sleep stub that records every requested delay instead of waiting. */
function recordingSleep() {
  const delays: number[] = [];
  const sleep = async (ms: number) => {
    delays.push(ms);
  };
  return { sleep, delays };
}

/** Fails `failures` times with the given error, then resolves with `value`. */
function failThenSucceed(failures: number, error: Error, value = 'ok') {
  let calls = 0;
  return vi.fn(async (attempt: number) => {
    calls++;
    if (calls <= failures) throw error;
    return value;
  });
}

describe('retry: success path', () => {
  it('returns the value of the first successful attempt without sleeping', async () => {
    const { sleep, delays } = recordingSleep();
    const fn = vi.fn(async () => 42);

    const result = await retry(fn, { maxAttempts: 3, baseDelayMs: 10, maxDelayMs: 100, sleep });

    expect(result).toBe(42);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(delays).toEqual([]);
  });

  it('passes attempt number 1 on the first try', async () => {
    const fn = vi.fn(async () => 'x');

    await retry(fn, { maxAttempts: 3, baseDelayMs: 10, maxDelayMs: 100, sleep: async () => {} });

    expect(fn).toHaveBeenCalledWith(1);
  });

  it('accepts a synchronous fn that returns a plain value', async () => {
    const result = await retry(() => 'sync', {
      maxAttempts: 1,
      baseDelayMs: 0,
      maxDelayMs: 0,
      sleep: async () => {},
    });

    expect(result).toBe('sync');
  });
});

describe('retry: attempt numbers', () => {
  it('passes 1, 2, 3 to fn on successive attempts', async () => {
    const fn = vi.fn(async (attempt: number) => {
      if (attempt < 3) throw new Error('nope');
      return attempt;
    });

    const result = await retry(fn, { maxAttempts: 5, baseDelayMs: 1, maxDelayMs: 10, sleep: async () => {} });

    expect(result).toBe(3);
    expect(fn.mock.calls).toEqual([[1], [2], [3]]);
  });
});

describe('retry: exponential backoff', () => {
  it('waits baseDelayMs after the first failure, then multiplies by factor', async () => {
    const { sleep, delays } = recordingSleep();
    const fn = failThenSucceed(3, new Error('boom'));

    await retry(fn, { maxAttempts: 5, baseDelayMs: 100, factor: 2, maxDelayMs: 10_000, sleep });

    expect(delays).toEqual([100, 200, 400]);
  });

  it('uses a factor of 2 when factor is omitted', async () => {
    const { sleep, delays } = recordingSleep();
    const fn = failThenSucceed(3, new Error('boom'));

    await retry(fn, { maxAttempts: 5, baseDelayMs: 50, maxDelayMs: 10_000, sleep });

    expect(delays).toEqual([50, 100, 200]);
  });

  it('never waits longer than maxDelayMs', async () => {
    const { sleep, delays } = recordingSleep();
    const fn = failThenSucceed(4, new Error('boom'));

    await retry(fn, { maxAttempts: 6, baseDelayMs: 100, factor: 10, maxDelayMs: 500, sleep });

    expect(delays).toEqual([100, 500, 500, 500]);
  });

  it('uses the built-in setTimeout sleep when none is given', async () => {
    const fn = failThenSucceed(1, new Error('boom'));

    const result = await retry(fn, { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: 5 });

    expect(result).toBe('ok');
    expect(fn).toHaveBeenCalledTimes(2);
  });
});

describe('retry: giving up', () => {
  it('calls fn exactly maxAttempts times and rejects with the last error', async () => {
    const { sleep, delays } = recordingSleep();
    const errors = [new Error('e1'), new Error('e2'), new Error('e3')];
    let i = 0;
    const fn = vi.fn(async () => {
      throw errors[i++];
    });

    await expect(
      retry(fn, { maxAttempts: 3, baseDelayMs: 10, maxDelayMs: 100, sleep }),
    ).rejects.toBe(errors[2]);

    expect(fn).toHaveBeenCalledTimes(3);
    expect(delays).toEqual([10, 20]);
  });

  it('with maxAttempts 1, makes one call, never sleeps, and rejects', async () => {
    const { sleep, delays } = recordingSleep();
    const err = new Error('only');
    const fn = vi.fn(async () => {
      throw err;
    });

    await expect(retry(fn, { maxAttempts: 1, baseDelayMs: 10, maxDelayMs: 100, sleep })).rejects.toBe(err);

    expect(fn).toHaveBeenCalledTimes(1);
    expect(delays).toEqual([]);
  });

  it('treats a synchronous throw from fn as a failed attempt and retries', async () => {
    const fn = vi.fn((attempt: number) => {
      if (attempt === 1) throw new Error('sync boom');
      return 'recovered';
    });

    const result = await retry(fn, { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: 5, sleep: async () => {} });

    expect(result).toBe('recovered');
    expect(fn).toHaveBeenCalledTimes(2);
  });
});

describe('retry: shouldRetry', () => {
  it('stops immediately when shouldRetry returns false and rejects with that error', async () => {
    const { sleep, delays } = recordingSleep();
    const err = new Error('fatal');
    const fn = vi.fn(async () => {
      throw err;
    });

    await expect(
      retry(fn, { maxAttempts: 5, baseDelayMs: 10, maxDelayMs: 100, shouldRetry: () => false, sleep }),
    ).rejects.toBe(err);

    expect(fn).toHaveBeenCalledTimes(1);
    expect(delays).toEqual([]);
  });

  it('receives the error and the failed attempt number', async () => {
    const e1 = new Error('first');
    const e2 = new Error('second');
    const errors = [e1, e2];
    let i = 0;
    const fn = vi.fn(async () => {
      throw errors[i++];
    });
    const shouldRetry = vi.fn(() => true);

    await expect(
      retry(fn, { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: 5, shouldRetry, sleep: async () => {} }),
    ).rejects.toBe(e2);

    expect(shouldRetry.mock.calls).toEqual([[e1, 1]]);
  });

  it('is not consulted after the final attempt', async () => {
    const shouldRetry = vi.fn(() => true);
    const fn = vi.fn(async () => {
      throw new Error('always');
    });

    await expect(
      retry(fn, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 5, shouldRetry, sleep: async () => {} }),
    ).rejects.toThrow('always');

    expect(shouldRetry).toHaveBeenCalledTimes(2);
  });
});

describe('retry: option validation', () => {
  const valid = { maxAttempts: 3, baseDelayMs: 10, maxDelayMs: 100 };

  it.each([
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
  ])('rejects with RangeError before calling fn when %s', async (_label, override) => {
    const { sleep, delays } = recordingSleep();
    const fn = vi.fn(async () => 'x');
    const options = { ...valid, sleep, ...override } as RetryOptions;

    await expect(retry(fn, options)).rejects.toBeInstanceOf(RangeError);

    expect(fn).not.toHaveBeenCalled();
    expect(delays).toEqual([]);
  });

  it('accepts zero delays and a factor of exactly 1', async () => {
    const { sleep, delays } = recordingSleep();
    const fn = failThenSucceed(2, new Error('boom'));

    const result = await retry(fn, { maxAttempts: 3, baseDelayMs: 0, factor: 1, maxDelayMs: 0, sleep });

    expect(result).toBe('ok');
    expect(delays).toEqual([0, 0]);
  });
});
