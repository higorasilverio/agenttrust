import { beforeEach, describe, expect, it, vi } from 'vitest';
import { retry, type RetryOptions } from '../src/index';

const noSleep = (_ms: number): Promise<void> => Promise.resolve();

const base = (overrides: Partial<RetryOptions> = {}): RetryOptions => ({
  maxAttempts: 3,
  baseDelayMs: 100,
  maxDelayMs: 10_000,
  sleep: noSleep,
  ...overrides,
});

describe('retry', () => {
  it('returns the result on first success without sleeping', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const result = await retry(async () => 'ok', base({ sleep }));
    expect(result).toBe('ok');
    expect(sleep).not.toHaveBeenCalled();
  });

  it('passes the attempt number starting at 1', async () => {
    const seen: number[] = [];
    await expect(
      retry(
        (attempt) => {
          seen.push(attempt);
          throw new Error('boom');
        },
        base({ maxAttempts: 3 }),
      ),
    ).rejects.toThrow('boom');
    expect(seen).toEqual([1, 2, 3]);
  });

  it('accepts synchronous functions', async () => {
    await expect(retry(() => 42, base())).resolves.toBe(42);
  });

  it('succeeds after transient failures', async () => {
    let calls = 0;
    const result = await retry(() => {
      calls++;
      if (calls < 3) throw new Error('transient');
      return 'done';
    }, base({ maxAttempts: 5 }));
    expect(result).toBe('done');
    expect(calls).toBe(3);
  });

  it('gives up after maxAttempts and throws the last error', async () => {
    const errors = [new Error('e1'), new Error('e2'), new Error('e3')];
    let i = 0;
    const fn = vi.fn(() => {
      throw errors[i++];
    });
    const sleep = vi.fn(async (_ms: number) => {});
    await expect(retry(fn, base({ maxAttempts: 3, sleep }))).rejects.toBe(errors[2]);
    expect(fn).toHaveBeenCalledTimes(3);
    // No sleep after the final failed attempt.
    expect(sleep).toHaveBeenCalledTimes(2);
  });

  it('maxAttempts = 1 means no retries and no sleeps', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const fn = vi.fn(() => {
      throw new Error('once');
    });
    await expect(retry(fn, base({ maxAttempts: 1, sleep }))).rejects.toThrow('once');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('uses exponential backoff with the default factor of 2', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    await expect(
      retry(
        () => {
          throw new Error('x');
        },
        base({ maxAttempts: 5, baseDelayMs: 100, maxDelayMs: 10_000, sleep }),
      ),
    ).rejects.toThrow('x');
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 200, 400, 800]);
  });

  it('uses a custom factor', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    await expect(
      retry(
        () => {
          throw new Error('x');
        },
        base({ maxAttempts: 4, baseDelayMs: 10, factor: 3, sleep }),
      ),
    ).rejects.toThrow('x');
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([10, 30, 90]);
  });

  it('caps each delay at maxDelayMs', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    await expect(
      retry(
        () => {
          throw new Error('x');
        },
        base({ maxAttempts: 6, baseDelayMs: 100, maxDelayMs: 300, sleep }),
      ),
    ).rejects.toThrow('x');
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 200, 300, 300, 300]);
  });

  it('stops immediately when shouldRetry returns false, throwing that error', async () => {
    const fatal = new Error('fatal');
    const fn = vi.fn(() => {
      throw fatal;
    });
    const sleep = vi.fn(async (_ms: number) => {});
    await expect(retry(fn, base({ maxAttempts: 5, sleep, shouldRetry: () => false }))).rejects.toBe(
      fatal,
    );
    expect(fn).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('passes the error and attempt number to shouldRetry', async () => {
    const err = new Error('e');
    const shouldRetry = vi.fn(() => true);
    await expect(
      retry(
        () => {
          throw err;
        },
        base({ maxAttempts: 2, shouldRetry }),
      ),
    ).rejects.toBe(err);
    expect(shouldRetry).toHaveBeenCalledTimes(1);
    expect(shouldRetry).toHaveBeenCalledWith(err, 1);
  });

  it('retries waiting on the custom sleep function', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    let calls = 0;
    await retry(() => {
      calls++;
      if (calls === 1) throw new Error('x');
      return 'ok';
    }, base({ sleep, baseDelayMs: 50 }));
    expect(sleep).toHaveBeenCalledWith(50);
  });

  it('uses real timers by default', async () => {
    const start = Date.now();
    let calls = 0;
    await retry(() => {
      calls++;
      if (calls === 1) throw new Error('x');
      return 'ok';
    }, { maxAttempts: 2, baseDelayMs: 20, maxDelayMs: 20 });
    expect(Date.now() - start).toBeGreaterThanOrEqual(15);
  });

  describe('option validation', () => {
    const fn = vi.fn(() => 'never');

    beforeEach(() => fn.mockClear());

    it.each([
      ['maxAttempts 0', { maxAttempts: 0 }],
      ['maxAttempts negative', { maxAttempts: -1 }],
      ['maxAttempts fractional', { maxAttempts: 1.5 }],
      ['maxAttempts NaN', { maxAttempts: NaN }],
      ['baseDelayMs negative', { baseDelayMs: -1 }],
      ['baseDelayMs Infinity', { baseDelayMs: Infinity }],
      ['baseDelayMs NaN', { baseDelayMs: NaN }],
      ['maxDelayMs negative', { maxDelayMs: -1 }],
      ['maxDelayMs NaN', { maxDelayMs: NaN }],
      ['factor below 1', { factor: 0.5 }],
      ['factor NaN', { factor: NaN }],
    ])('rejects with RangeError and does no work: %s', async (_name, overrides) => {
      await expect(retry(fn, base(overrides as Partial<RetryOptions>))).rejects.toBeInstanceOf(
        RangeError,
      );
      expect(fn).not.toHaveBeenCalled();
    });

    it('accepts maxAttempts 1 and zero delays', async () => {
      await expect(
        retry(() => 'v', { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0 }),
      ).resolves.toBe('v');
    });
  });
});
