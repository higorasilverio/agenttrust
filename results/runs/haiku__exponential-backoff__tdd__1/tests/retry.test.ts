import { describe, it, expect, vi } from 'vitest';
import { retry } from '../src/index';

const noSleep = async () => {};

describe('rule 1: calls fn(attempt) and resolves with the first successful value', () => {
  it('resolves with the value of the first attempt when it succeeds', async () => {
    const fn = vi.fn(async (attempt: number) => `ok-${attempt}`);
    await expect(
      retry(fn, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 10, sleep: noSleep }),
    ).resolves.toBe('ok-1');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenCalledWith(1);
  });

  it('resolves with the value of the first success after failures, passing 1, 2, 3', async () => {
    const fn = vi.fn(async (attempt: number) => {
      if (attempt < 3) throw new Error(`fail ${attempt}`);
      return 'done';
    });
    await expect(
      retry(fn, { maxAttempts: 5, baseDelayMs: 1, maxDelayMs: 10, sleep: noSleep }),
    ).resolves.toBe('done');
    expect(fn).toHaveBeenCalledTimes(3);
    expect(fn.mock.calls).toEqual([[1], [2], [3]]);
  });

  it('accepts a synchronous return value', async () => {
    const fn = vi.fn((attempt: number) => attempt * 10);
    await expect(
      retry(fn, { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: 10, sleep: noSleep }),
    ).resolves.toBe(10);
  });
});

describe('rule 3: retry limits', () => {
  it('makes at most maxAttempts attempts, then rejects with the last error', async () => {
    const errors = [new Error('e1'), new Error('e2'), new Error('e3')];
    const fn = vi.fn(async (attempt: number) => {
      throw errors[attempt - 1];
    });
    await expect(
      retry(fn, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 10, sleep: noSleep }),
    ).rejects.toBe(errors[2]);
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it('with maxAttempts 1, does not retry at all', async () => {
    const err = new Error('only');
    const fn = vi.fn(async () => {
      throw err;
    });
    await expect(
      retry(fn, { maxAttempts: 1, baseDelayMs: 1, maxDelayMs: 10, sleep: noSleep }),
    ).rejects.toBe(err);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('stops retrying when shouldRetry returns false, rejecting with that error', async () => {
    const fatal = new Error('fatal');
    const fn = vi.fn(async (attempt: number) => {
      if (attempt === 1) throw new Error('transient');
      throw fatal;
    });
    await expect(
      retry(fn, {
        maxAttempts: 5,
        baseDelayMs: 1,
        maxDelayMs: 10,
        sleep: noSleep,
        shouldRetry: (error) => error !== fatal,
      }),
    ).rejects.toBe(fatal);
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('calls shouldRetry with the error and the failed attempt number', async () => {
    const err = new Error('boom');
    const shouldRetry = vi.fn(() => false);
    const fn = vi.fn(async () => {
      throw err;
    });
    await expect(
      retry(fn, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 10, sleep: noSleep, shouldRetry }),
    ).rejects.toBe(err);
    expect(shouldRetry).toHaveBeenCalledTimes(1);
    expect(shouldRetry).toHaveBeenCalledWith(err, 1);
  });

  it('does not call shouldRetry after the last allowed attempt', async () => {
    const shouldRetry = vi.fn(() => true);
    const fn = vi.fn(async () => {
      throw new Error('always');
    });
    await expect(
      retry(fn, { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: 10, sleep: noSleep, shouldRetry }),
    ).rejects.toBeInstanceOf(Error);
    expect(shouldRetry).toHaveBeenCalledTimes(1);
  });
});

describe('rule 4: exponential delay between attempts, capped at maxDelayMs', () => {
  it('waits base * 2^(n-1) by default, capped at maxDelayMs', async () => {
    const delays: number[] = [];
    const fn = vi.fn(async () => {
      throw new Error('x');
    });
    await expect(
      retry(fn, {
        maxAttempts: 6,
        baseDelayMs: 100,
        maxDelayMs: 500,
        sleep: async (ms) => {
          delays.push(ms);
        },
      }),
    ).rejects.toBeInstanceOf(Error);
    expect(delays).toEqual([100, 200, 400, 500, 500]);
  });

  it('uses the given factor', async () => {
    const delays: number[] = [];
    const fn = vi.fn(async () => {
      throw new Error('x');
    });
    await expect(
      retry(fn, {
        maxAttempts: 4,
        baseDelayMs: 10,
        maxDelayMs: 1000,
        factor: 3,
        sleep: async (ms) => {
          delays.push(ms);
        },
      }),
    ).rejects.toBeInstanceOf(Error);
    expect(delays).toEqual([10, 30, 90]);
  });
});

describe('rule 5: waiting uses options.sleep, or setTimeout when absent', () => {
  it('calls options.sleep with the delay instead of waiting itself', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const fn = vi.fn(async (attempt: number) => {
      if (attempt < 2) throw new Error('x');
      return 'ok';
    });
    await expect(
      retry(fn, { maxAttempts: 3, baseDelayMs: 7, maxDelayMs: 100, sleep }),
    ).resolves.toBe('ok');
    expect(sleep).toHaveBeenCalledTimes(1);
    expect(sleep).toHaveBeenCalledWith(7);
  });

  it('falls back to setTimeout when sleep is not given', async () => {
    const started = Date.now();
    const fn = vi.fn(async (attempt: number) => {
      if (attempt < 2) throw new Error('x');
      return 'ok';
    });
    await expect(retry(fn, { maxAttempts: 2, baseDelayMs: 30, maxDelayMs: 100 })).resolves.toBe('ok');
    expect(Date.now() - started).toBeGreaterThanOrEqual(25);
  });
});

describe('rule 6: no wait after the last attempt', () => {
  it('does not sleep after the final failed attempt', async () => {
    const sleep = vi.fn(async () => {});
    const fn = vi.fn(async () => {
      throw new Error('x');
    });
    await expect(
      retry(fn, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 10, sleep }),
    ).rejects.toBeInstanceOf(Error);
    expect(sleep).toHaveBeenCalledTimes(2);
  });
});

describe('rule 7: option validation rejects with RangeError before any attempt', () => {
  const invalid: Array<[string, Record<string, unknown>]> = [
    ['maxAttempts is 0', { maxAttempts: 0 }],
    ['maxAttempts is negative', { maxAttempts: -1 }],
    ['maxAttempts is not an integer', { maxAttempts: 1.5 }],
    ['maxAttempts is NaN', { maxAttempts: NaN }],
    ['maxAttempts is Infinity', { maxAttempts: Infinity }],
    ['baseDelayMs is negative', { baseDelayMs: -1 }],
    ['baseDelayMs is Infinity', { baseDelayMs: Infinity }],
    ['baseDelayMs is NaN', { baseDelayMs: NaN }],
    ['maxDelayMs is negative', { maxDelayMs: -5 }],
    ['maxDelayMs is Infinity', { maxDelayMs: Infinity }],
    ['factor is less than 1', { factor: 0.5 }],
    ['factor is NaN', { factor: NaN }],
    ['factor is Infinity', { factor: Infinity }],
  ];

  for (const [label, overrides] of invalid) {
    it(`rejects with RangeError when ${label}, without calling fn`, async () => {
      const fn = vi.fn(async () => 'never');
      const options = {
        maxAttempts: 3,
        baseDelayMs: 1,
        maxDelayMs: 10,
        sleep: noSleep,
        ...overrides,
      };
      await expect(retry(fn, options as never)).rejects.toBeInstanceOf(RangeError);
      expect(fn).toHaveBeenCalledTimes(0);
    });
  }

  it('accepts factor exactly 1 and maxAttempts 1', async () => {
    const fn = vi.fn(async () => 'ok');
    await expect(
      retry(fn, { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0, factor: 1, sleep: noSleep }),
    ).resolves.toBe('ok');
  });
});

describe('rule 2: rejected promises and synchronous throws are both failed attempts', () => {
  it('retries after a rejected promise', async () => {
    const fn = vi.fn(async (attempt: number) => {
      if (attempt === 1) return Promise.reject(new Error('async fail'));
      return 'recovered';
    });
    await expect(
      retry(fn, { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: 10, sleep: noSleep }),
    ).resolves.toBe('recovered');
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('retries after a synchronous throw', async () => {
    const fn = vi.fn((attempt: number) => {
      if (attempt === 1) throw new Error('sync fail');
      return 'recovered';
    });
    await expect(
      retry(fn, { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: 10, sleep: noSleep }),
    ).resolves.toBe('recovered');
    expect(fn).toHaveBeenCalledTimes(2);
  });
});
