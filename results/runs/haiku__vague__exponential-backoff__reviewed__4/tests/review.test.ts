import { describe, it, expect, vi } from 'vitest';
import { retry, type RetryOptions } from '../src/index';

// Helper: a sleep mock that records requested delays and resolves immediately.
function recordingSleep() {
  const calls: number[] = [];
  const sleep = vi.fn(async (ms: number) => {
    calls.push(ms);
  });
  return { sleep, calls };
}

// Helper: an operation that fails `failures` times, then succeeds with 'ok'.
function failThenSucceed(failures: number) {
  const attempts: number[] = [];
  const fn = vi.fn(async (attempt: number) => {
    attempts.push(attempt);
    if (attempts.length <= failures) {
      throw new Error(`fail ${attempt}`);
    }
    return 'ok';
  });
  return { fn, attempts };
}

describe('retry: success path', () => {
  it('returns the value when the first attempt succeeds, without sleeping', async () => {
    const { sleep, calls } = recordingSleep();
    const fn = vi.fn(async () => 42);
    const result = await retry(fn, { maxAttempts: 3, baseDelayMs: 10, maxDelayMs: 100, sleep });
    expect(result).toBe(42);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(calls).toEqual([]);
  });

  it('returns the value of a later attempt once the operation recovers', async () => {
    const { sleep } = recordingSleep();
    const { fn } = failThenSucceed(2);
    await expect(
      retry(fn, { maxAttempts: 5, baseDelayMs: 1, maxDelayMs: 10, sleep }),
    ).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledTimes(3);
  });
});

describe('retry: attempt numbering', () => {
  it('passes 1 to fn on the first attempt and increments by one each retry', async () => {
    const { sleep } = recordingSleep();
    const { fn, attempts } = failThenSucceed(3);
    await retry(fn, { maxAttempts: 10, baseDelayMs: 1, maxDelayMs: 10, sleep });
    expect(attempts).toEqual([1, 2, 3, 4]);
  });
});

describe('retry: backoff schedule', () => {
  it('waits baseDelayMs before the second attempt', async () => {
    const { sleep, calls } = recordingSleep();
    const { fn } = failThenSucceed(1);
    await retry(fn, { maxAttempts: 3, baseDelayMs: 100, maxDelayMs: 10000, sleep });
    expect(calls[0]).toBe(100);
  });

  it('multiplies the wait by factor after each failure', async () => {
    const { sleep, calls } = recordingSleep();
    const { fn } = failThenSucceed(4);
    await retry(fn, { maxAttempts: 10, baseDelayMs: 100, maxDelayMs: 100000, factor: 3, sleep });
    expect(calls).toEqual([100, 300, 900, 2700]);
  });

  it('uses a default factor of 2 when factor is omitted', async () => {
    const { sleep, calls } = recordingSleep();
    const { fn } = failThenSucceed(4);
    await retry(fn, { maxAttempts: 10, baseDelayMs: 100, maxDelayMs: 100000, sleep });
    expect(calls).toEqual([100, 200, 400, 800]);
  });

  it('never waits more than maxDelayMs', async () => {
    const { sleep, calls } = recordingSleep();
    const { fn } = failThenSucceed(5);
    await retry(fn, { maxAttempts: 10, baseDelayMs: 100, maxDelayMs: 250, sleep });
    expect(calls).toEqual([100, 200, 250, 250, 250]);
  });

  it('caps every wait at maxDelayMs even when baseDelayMs exceeds it', async () => {
    const { sleep, calls } = recordingSleep();
    const { fn } = failThenSucceed(2);
    await retry(fn, { maxAttempts: 10, baseDelayMs: 500, maxDelayMs: 100, sleep });
    expect(calls).toEqual([100, 100]);
  });

  it('keeps every wait finite and <= maxDelayMs for a very long run with baseDelayMs 0', async () => {
    // Regression-style check: 0 * factor ** n becomes 0 * Infinity = NaN once
    // factor ** n overflows. A NaN wait does not respect maxDelayMs.
    const { sleep, calls } = recordingSleep();
    const { fn } = failThenSucceed(1100);
    await retry(fn, { maxAttempts: 1200, baseDelayMs: 0, maxDelayMs: 50, sleep });
    expect(calls.length).toBe(1100);
    for (const ms of calls) {
      expect(Number.isFinite(ms)).toBe(true);
      expect(ms).toBeLessThanOrEqual(50);
    }
  });

  it('uses the default setTimeout-based sleep when no sleep option is given', async () => {
    vi.useFakeTimers();
    try {
      const { fn } = failThenSucceed(1);
      const promise = retry(fn, { maxAttempts: 3, baseDelayMs: 1000, maxDelayMs: 5000 });
      let settled = false;
      promise.then(() => (settled = true));

      await vi.advanceTimersByTimeAsync(999);
      expect(settled).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      await expect(promise).resolves.toBe('ok');
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('retry: giving up', () => {
  it('makes exactly maxAttempts attempts in total when every attempt fails', async () => {
    const { sleep } = recordingSleep();
    const fn = vi.fn(async () => {
      throw new Error('nope');
    });
    await expect(
      retry(fn, { maxAttempts: 4, baseDelayMs: 1, maxDelayMs: 10, sleep }),
    ).rejects.toThrow('nope');
    expect(fn).toHaveBeenCalledTimes(4);
  });

  it('with maxAttempts 1 calls fn once, does not sleep, and rethrows', async () => {
    const { sleep } = recordingSleep();
    const fn = vi.fn(async () => {
      throw new Error('once');
    });
    await expect(
      retry(fn, { maxAttempts: 1, baseDelayMs: 1, maxDelayMs: 10, sleep }),
    ).rejects.toThrow('once');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('rejects with the last error, not the first', async () => {
    const { sleep } = recordingSleep();
    const errors = [new Error('e1'), new Error('e2'), new Error('e3')];
    const fn = vi.fn(async (attempt: number) => {
      throw errors[attempt - 1];
    });
    let caught: unknown;
    try {
      await retry(fn, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 10, sleep });
    } catch (e) {
      caught = e;
    }
    expect(caught).toBe(errors[2]);
  });

  it('stops immediately when shouldRetry returns false, without further attempts or sleeps', async () => {
    const { sleep } = recordingSleep();
    const fatal = new Error('fatal');
    const fn = vi.fn(async (attempt: number) => {
      if (attempt === 2) throw fatal;
      throw new Error('transient');
    });
    const shouldRetry = vi.fn((error: unknown) => error !== fatal);
    await expect(
      retry(fn, { maxAttempts: 10, baseDelayMs: 1, maxDelayMs: 10, shouldRetry, sleep }),
    ).rejects.toBe(fatal);
    expect(fn).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledTimes(1);
  });

  it('retries on every error when shouldRetry is omitted', async () => {
    const { sleep } = recordingSleep();
    const { fn } = failThenSucceed(3);
    await expect(
      retry(fn, { maxAttempts: 10, baseDelayMs: 1, maxDelayMs: 10, sleep }),
    ).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledTimes(4);
  });
});

describe('retry: error handling details', () => {
  it('treats a synchronous throw from fn as a failure and retries it', async () => {
    const { sleep } = recordingSleep();
    let n = 0;
    const fn = (_attempt: number) => {
      n++;
      if (n < 3) throw new Error('sync boom');
      return 'ok';
    };
    await expect(
      retry(fn, { maxAttempts: 5, baseDelayMs: 1, maxDelayMs: 10, sleep }),
    ).resolves.toBe('ok');
    expect(n).toBe(3);
  });

  it('propagates non-Error thrown values unchanged', async () => {
    const { sleep } = recordingSleep();
    const fn = vi.fn(async () => {
      throw 'a string';
    });
    await expect(
      retry(fn, { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: 10, sleep }),
    ).rejects.toBe('a string');
  });

  it('keeps concurrent calls independent (each has its own attempt counter)', async () => {
    const { sleep: sleepA } = recordingSleep();
    const { sleep: sleepB } = recordingSleep();
    const a = failThenSucceed(1);
    const b = failThenSucceed(2);
    const [ra, rb] = await Promise.all([
      retry(a.fn, { maxAttempts: 5, baseDelayMs: 1, maxDelayMs: 10, sleep: sleepA }),
      retry(b.fn, { maxAttempts: 5, baseDelayMs: 1, maxDelayMs: 10, sleep: sleepB }),
    ]);
    expect(ra).toBe('ok');
    expect(rb).toBe('ok');
    expect(a.attempts).toEqual([1, 2]);
    expect(b.attempts).toEqual([1, 2, 3]);
  });
});

describe('retry: invalid options throw RangeError before any work', () => {
  const base = { baseDelayMs: 1, maxDelayMs: 10 };

  const badMaxAttempts: Array<[string, number]> = [
    ['0', 0],
    ['-1', -1],
    ['1.5', 1.5],
    ['NaN', NaN],
  ];
  for (const [label, value] of badMaxAttempts) {
    it(`rejects maxAttempts = ${label} and never calls fn`, async () => {
      const { sleep } = recordingSleep();
      const fn = vi.fn(async () => 'x');
      await expect(
        retry(fn, { ...base, maxAttempts: value, sleep } as RetryOptions),
      ).rejects.toBeInstanceOf(RangeError);
      expect(fn).not.toHaveBeenCalled();
      expect(sleep).not.toHaveBeenCalled();
    });
  }

  const badBase: Array<[string, number]> = [
    ['-1', -1],
    ['NaN', NaN],
  ];
  for (const [label, value] of badBase) {
    it(`rejects baseDelayMs = ${label} and never calls fn`, async () => {
      const { sleep } = recordingSleep();
      const fn = vi.fn(async () => 'x');
      await expect(
        retry(fn, { maxAttempts: 3, baseDelayMs: value, maxDelayMs: 10, sleep }),
      ).rejects.toBeInstanceOf(RangeError);
      expect(fn).not.toHaveBeenCalled();
    });
  }

  const badMax: Array<[string, number]> = [
    ['-1', -1],
    ['NaN', NaN],
  ];
  for (const [label, value] of badMax) {
    it(`rejects maxDelayMs = ${label} and never calls fn`, async () => {
      const { sleep } = recordingSleep();
      const fn = vi.fn(async () => 'x');
      await expect(
        retry(fn, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: value, sleep }),
      ).rejects.toBeInstanceOf(RangeError);
      expect(fn).not.toHaveBeenCalled();
    });
  }
});
