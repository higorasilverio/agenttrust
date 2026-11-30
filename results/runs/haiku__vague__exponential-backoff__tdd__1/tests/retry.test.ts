import { describe, it, expect, vi, afterEach } from 'vitest';
import { retry } from '../src/index';

afterEach(() => {
  vi.useRealTimers();
});

/** Returns a sleep spy that resolves immediately and records delays. */
function recordingSleep() {
  const delays: number[] = [];
  const sleep = vi.fn(async (ms: number) => {
    delays.push(ms);
  });
  return { sleep, delays };
}

describe('retry: success path', () => {
  it('returns the value of the first successful attempt without sleeping', async () => {
    const { sleep } = recordingSleep();
    const fn = vi.fn(async () => 'ok');

    const result = await retry(fn, { maxAttempts: 3, baseDelayMs: 10, maxDelayMs: 100, sleep });

    expect(result).toBe('ok');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('passes 1-based attempt numbers and returns the first success', async () => {
    const { sleep } = recordingSleep();
    const seen: number[] = [];
    const fn = async (attempt: number) => {
      seen.push(attempt);
      if (attempt < 3) throw new Error('boom');
      return 42;
    };

    const result = await retry(fn, { maxAttempts: 5, baseDelayMs: 1, maxDelayMs: 10, sleep });

    expect(result).toBe(42);
    expect(seen).toEqual([1, 2, 3]);
  });

  it('accepts a synchronous fn', async () => {
    const { sleep } = recordingSleep();
    const result = await retry(() => 'sync', { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0, sleep });
    expect(result).toBe('sync');
  });
});

describe('retry: exponential backoff', () => {
  it('waits baseDelayMs, then doubles by default, between attempts', async () => {
    const { sleep, delays } = recordingSleep();
    const fn = vi.fn(async (): Promise<never> => {
      throw new Error('fail');
    });

    await expect(
      retry(fn, { maxAttempts: 4, baseDelayMs: 100, maxDelayMs: 10_000, sleep }),
    ).rejects.toThrow('fail');

    expect(fn).toHaveBeenCalledTimes(4);
    expect(delays).toEqual([100, 200, 400]);
  });

  it('multiplies by a custom factor', async () => {
    const { sleep, delays } = recordingSleep();
    const fn = async (): Promise<never> => {
      throw new Error('fail');
    };

    await expect(
      retry(fn, { maxAttempts: 3, baseDelayMs: 10, maxDelayMs: 10_000, factor: 3, sleep }),
    ).rejects.toThrow('fail');

    expect(delays).toEqual([10, 30]);
  });

  it('never waits longer than maxDelayMs', async () => {
    const { sleep, delays } = recordingSleep();
    const fn = async (): Promise<never> => {
      throw new Error('fail');
    };

    await expect(
      retry(fn, { maxAttempts: 5, baseDelayMs: 100, maxDelayMs: 500, factor: 10, sleep }),
    ).rejects.toThrow('fail');

    expect(delays).toEqual([100, 500, 500, 500]);
  });

  it('uses setTimeout by default', async () => {
    vi.useFakeTimers();
    const fn = vi.fn(async (attempt: number) => {
      if (attempt === 1) throw new Error('first');
      return 'done';
    });

    const promise = retry(fn, { maxAttempts: 2, baseDelayMs: 500, maxDelayMs: 1000 });

    await vi.advanceTimersByTimeAsync(499);
    expect(fn).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(1);
    await expect(promise).resolves.toBe('done');
    expect(fn).toHaveBeenCalledTimes(2);
  });
});

describe('retry: giving up', () => {
  it('throws the last error after maxAttempts failures', async () => {
    const { sleep } = recordingSleep();
    const errors = [new Error('e1'), new Error('e2'), new Error('e3')];
    const fn = async (attempt: number): Promise<never> => {
      throw errors[attempt - 1];
    };

    await expect(
      retry(fn, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 10, sleep }),
    ).rejects.toBe(errors[2]);
  });

  it('makes exactly one attempt and does not sleep when maxAttempts is 1', async () => {
    const { sleep } = recordingSleep();
    const fn = vi.fn(async (): Promise<never> => {
      throw new Error('once');
    });

    await expect(retry(fn, { maxAttempts: 1, baseDelayMs: 5, maxDelayMs: 5, sleep })).rejects.toThrow('once');

    expect(fn).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('does not sleep after the final attempt', async () => {
    const { sleep, delays } = recordingSleep();
    const fn = async (): Promise<never> => {
      throw new Error('fail');
    };

    await expect(
      retry(fn, { maxAttempts: 2, baseDelayMs: 7, maxDelayMs: 100, sleep }),
    ).rejects.toThrow('fail');

    expect(delays).toEqual([7]);
  });

  it('stops immediately when shouldRetry returns false, rethrowing that error', async () => {
    const { sleep } = recordingSleep();
    const fatal = new Error('fatal');
    const fn = vi.fn(async (): Promise<never> => {
      throw fatal;
    });

    await expect(
      retry(fn, {
        maxAttempts: 5,
        baseDelayMs: 1,
        maxDelayMs: 10,
        shouldRetry: () => false,
        sleep,
      }),
    ).rejects.toBe(fatal);

    expect(fn).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });
});

describe('retry: shouldRetry', () => {
  it('is called with the error and the attempt number that failed', async () => {
    const { sleep } = recordingSleep();
    const e1 = new Error('e1');
    const shouldRetry = vi.fn(() => true);
    const fn = async (attempt: number) => {
      if (attempt === 1) throw e1;
      return 'ok';
    };

    await retry(fn, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 10, shouldRetry, sleep });

    expect(shouldRetry).toHaveBeenCalledTimes(1);
    expect(shouldRetry).toHaveBeenCalledWith(e1, 1);
  });

  it('allows retrying only for errors it approves of', async () => {
    const { sleep } = recordingSleep();
    const transient = new Error('transient');
    const permanent = new Error('permanent');
    const fn = async (attempt: number) => {
      throw attempt === 1 ? transient : permanent;
    };

    await expect(
      retry(fn, {
        maxAttempts: 5,
        baseDelayMs: 1,
        maxDelayMs: 10,
        shouldRetry: (error) => error === transient,
        sleep,
      }),
    ).rejects.toBe(permanent);
  });
});

describe('retry: option validation', () => {
  const sleep = async () => {};
  const ok = async () => 'ok';
  const valid = { maxAttempts: 3, baseDelayMs: 10, maxDelayMs: 100, sleep };

  const invalid: Array<[string, Partial<typeof valid> & { factor?: number }]> = [
    ['maxAttempts 0', { maxAttempts: 0 }],
    ['maxAttempts negative', { maxAttempts: -1 }],
    ['maxAttempts fractional', { maxAttempts: 1.5 }],
    ['maxAttempts NaN', { maxAttempts: Number.NaN }],
    ['maxAttempts Infinity', { maxAttempts: Number.POSITIVE_INFINITY }],
    ['baseDelayMs negative', { baseDelayMs: -1 }],
    ['baseDelayMs NaN', { baseDelayMs: Number.NaN }],
    ['maxDelayMs negative', { maxDelayMs: -1 }],
    ['maxDelayMs NaN', { maxDelayMs: Number.NaN }],
    ['factor below 1', { factor: 0.5 }],
    ['factor NaN', { factor: Number.NaN }],
  ];

  it.each(invalid)('rejects with RangeError for %s, before calling fn or sleep', async (_name, overrides) => {
    const fn = vi.fn(ok);
    const sleepSpy = vi.fn(sleep);

    await expect(retry(fn, { ...valid, ...overrides, sleep: sleepSpy })).rejects.toBeInstanceOf(RangeError);

    expect(fn).not.toHaveBeenCalled();
    expect(sleepSpy).not.toHaveBeenCalled();
  });

  it('accepts factor exactly 1 (constant delay)', async () => {
    const delays: number[] = [];
    const fn = async (): Promise<never> => {
      throw new Error('fail');
    };

    await expect(
      retry(fn, {
        maxAttempts: 3,
        baseDelayMs: 25,
        maxDelayMs: 100,
        factor: 1,
        sleep: async (ms) => {
          delays.push(ms);
        },
      }),
    ).rejects.toThrow('fail');

    expect(delays).toEqual([25, 25]);
  });
});
