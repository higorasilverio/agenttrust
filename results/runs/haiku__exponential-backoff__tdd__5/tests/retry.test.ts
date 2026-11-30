import { describe, it, expect, vi } from 'vitest';
import { retry } from '../src/index';

const noSleep = async (_ms: number) => {};

describe('rule 1: calls fn(attempt) and resolves with first success', () => {
  it('passes attempt numbers starting at 1 and resolves with the first successful value', async () => {
    const fn = vi.fn(async (attempt: number) => {
      if (attempt < 3) throw new Error(`fail ${attempt}`);
      return `ok on ${attempt}`;
    });

    const result = await retry(fn, { maxAttempts: 5, baseDelayMs: 1, maxDelayMs: 1, sleep: noSleep });

    expect(result).toBe('ok on 3');
    expect(fn.mock.calls.map((c) => c[0])).toEqual([1, 2, 3]);
  });

  it('supports a synchronous return value', async () => {
    const result = await retry(() => 42, { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0 });
    expect(result).toBe(42);
  });
});

describe('rule 2: failures are rejected promises or synchronous throws', () => {
  it('treats a synchronous throw as a failed attempt and retries', async () => {
    const fn = vi.fn((attempt: number) => {
      if (attempt === 1) throw new Error('sync boom');
      return 'recovered';
    });

    const result = await retry(fn, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 1, sleep: noSleep });

    expect(result).toBe('recovered');
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('treats a rejected promise as a failed attempt and retries', async () => {
    const fn = vi.fn(async (attempt: number) => {
      if (attempt === 1) throw new Error('async boom');
      return 'recovered';
    });

    const result = await retry(fn, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 1, sleep: noSleep });

    expect(result).toBe('recovered');
    expect(fn).toHaveBeenCalledTimes(2);
  });
});

describe('rule 3: retry limits', () => {
  it('stops after maxAttempts attempts, counting the first one', async () => {
    const fn = vi.fn(async () => {
      throw new Error('always');
    });

    await expect(
      retry(fn, { maxAttempts: 4, baseDelayMs: 1, maxDelayMs: 1, sleep: noSleep }),
    ).rejects.toThrow('always');
    expect(fn).toHaveBeenCalledTimes(4);
  });

  it('does not retry when maxAttempts is 1', async () => {
    const fn = vi.fn(async () => {
      throw new Error('once');
    });

    await expect(
      retry(fn, { maxAttempts: 1, baseDelayMs: 1, maxDelayMs: 1, sleep: noSleep }),
    ).rejects.toThrow('once');
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('stops immediately when shouldRetry returns false', async () => {
    const fn = vi.fn(async () => {
      throw new Error('fatal');
    });

    await expect(
      retry(fn, {
        maxAttempts: 10,
        baseDelayMs: 1,
        maxDelayMs: 1,
        sleep: noSleep,
        shouldRetry: () => false,
      }),
    ).rejects.toThrow('fatal');
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('calls shouldRetry with the error and the attempt number that failed', async () => {
    const err1 = new Error('e1');
    const err2 = new Error('e2');
    const fn = vi.fn(async (attempt: number) => {
      throw attempt === 1 ? err1 : err2;
    });
    const shouldRetry = vi.fn(() => true);

    await expect(
      retry(fn, { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: 1, sleep: noSleep, shouldRetry }),
    ).rejects.toBe(err2);

    expect(shouldRetry.mock.calls).toEqual([
      [err1, 1],
    ]);
  });

  it('retries by default when shouldRetry is not given', async () => {
    const fn = vi.fn(async (attempt: number) => {
      if (attempt < 3) throw new Error('x');
      return 'done';
    });

    const result = await retry(fn, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 1, sleep: noSleep });

    expect(result).toBe('done');
    expect(fn).toHaveBeenCalledTimes(3);
  });
});

describe('rule 4: exponential delay capped at maxDelayMs', () => {
  it('waits baseDelayMs * 2^(n-1) by default, capped at maxDelayMs', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const fn = vi.fn(async () => {
      throw new Error('x');
    });

    await expect(
      retry(fn, { maxAttempts: 6, baseDelayMs: 100, maxDelayMs: 500, sleep }),
    ).rejects.toThrow('x');

    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 200, 400, 500, 500]);
  });

  it('uses a custom factor', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const fn = vi.fn(async () => {
      throw new Error('x');
    });

    await expect(
      retry(fn, { maxAttempts: 4, baseDelayMs: 10, maxDelayMs: 10000, factor: 3, sleep }),
    ).rejects.toThrow('x');

    expect(sleep.mock.calls.map((c) => c[0])).toEqual([10, 30, 90]);
  });
});

describe('rule 5: sleep option or setTimeout', () => {
  it('uses options.sleep when given and not setTimeout', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const fn = vi.fn(async (attempt: number) => {
      if (attempt === 1) throw new Error('x');
      return 'ok';
    });
    const spy = vi.spyOn(globalThis, 'setTimeout');

    await retry(fn, { maxAttempts: 2, baseDelayMs: 5, maxDelayMs: 5, sleep });

    expect(sleep).toHaveBeenCalledWith(5);
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it('falls back to setTimeout when sleep is not given', async () => {
    vi.useFakeTimers();
    try {
      const fn = vi.fn(async (attempt: number) => {
        if (attempt === 1) throw new Error('x');
        return 'ok';
      });

      const promise = retry(fn, { maxAttempts: 2, baseDelayMs: 1000, maxDelayMs: 1000 });
      await vi.advanceTimersByTimeAsync(999);
      expect(fn).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(1);

      await expect(promise).resolves.toBe('ok');
      expect(fn).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('rule 6: no wait after last attempt, reject with last error', () => {
  it('does not sleep after the final failed attempt', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const fn = vi.fn(async () => {
      throw new Error('x');
    });

    await expect(
      retry(fn, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 1, sleep }),
    ).rejects.toThrow('x');

    expect(sleep).toHaveBeenCalledTimes(2);
  });

  it('rejects with the error of the last attempt', async () => {
    const fn = vi.fn(async (attempt: number) => {
      throw new Error(`attempt ${attempt}`);
    });

    await expect(
      retry(fn, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 1, sleep: noSleep }),
    ).rejects.toThrow('attempt 3');
  });
});

describe('rule 7: option validation rejects with RangeError before any call', () => {
  const base = { maxAttempts: 3, baseDelayMs: 10, maxDelayMs: 100, sleep: noSleep };

  const invalid: Array<[string, Record<string, unknown>]> = [
    ['maxAttempts is 0', { maxAttempts: 0 }],
    ['maxAttempts is negative', { maxAttempts: -1 }],
    ['maxAttempts is not an integer', { maxAttempts: 2.5 }],
    ['maxAttempts is NaN', { maxAttempts: NaN }],
    ['maxAttempts is Infinity', { maxAttempts: Infinity }],
    ['baseDelayMs is negative', { baseDelayMs: -1 }],
    ['baseDelayMs is Infinity', { baseDelayMs: Infinity }],
    ['baseDelayMs is NaN', { baseDelayMs: NaN }],
    ['maxDelayMs is negative', { maxDelayMs: -1 }],
    ['maxDelayMs is Infinity', { maxDelayMs: Infinity }],
    ['factor is less than 1', { factor: 0.5 }],
    ['factor is Infinity', { factor: Infinity }],
    ['factor is NaN', { factor: NaN }],
  ];

  it.each(invalid)('rejects with RangeError when %s', async (_name, override) => {
    const fn = vi.fn(async () => 'should not run');

    await expect(retry(fn, { ...base, ...override } as any)).rejects.toBeInstanceOf(RangeError);
    expect(fn).not.toHaveBeenCalled();
  });

  it('accepts valid boundary values (maxAttempts 1, zero delays, factor 1)', async () => {
    const fn = vi.fn(async () => 'fine');

    await expect(
      retry(fn, { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0, factor: 1 }),
    ).resolves.toBe('fine');
    expect(fn).toHaveBeenCalledTimes(1);
  });
});
