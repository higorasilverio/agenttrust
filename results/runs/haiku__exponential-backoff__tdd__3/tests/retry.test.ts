import { describe, it, expect, vi } from 'vitest';
import { retry } from '../src/index';

const noSleep = async () => {};

// Guard: an unbounded retry loop would block the event loop forever (and
// exhaust memory), so any test fn that keeps failing past this many calls
// resolves instead. That makes the test fail cleanly rather than hang.
const RUNAWAY_GUARD = 50;

/** fn that always fails with the given error (or an error built from the attempt number). */
function alwaysFails(make: (attempt: number) => unknown = (a) => new Error(`fail ${a}`)) {
  return vi.fn(async (attempt: number) => {
    if (attempt > RUNAWAY_GUARD) return 'runaway';
    throw make(attempt);
  });
}

const base = { baseDelayMs: 1, maxDelayMs: 10, sleep: noSleep };

describe('rule 1: calls fn(attempt) starting at 1 and resolves with first success', () => {
  it('resolves with the value of the first successful attempt and passes attempt numbers from 1', async () => {
    const fn = vi.fn(async (attempt: number) => {
      if (attempt < 3) throw new Error('fail');
      return `ok-${attempt}`;
    });
    const result = await retry(fn, { maxAttempts: 5, ...base });
    expect(result).toBe('ok-3');
    expect(fn.mock.calls.map((c) => c[0])).toEqual([1, 2, 3]);
  });

  it('calls fn only once when the first attempt succeeds', async () => {
    const fn = vi.fn(async () => 42);
    await expect(retry(fn, { maxAttempts: 3, ...base })).resolves.toBe(42);
    expect(fn).toHaveBeenCalledTimes(1);
  });
});

describe('rule 2: both synchronous throws and rejected promises count as failed attempts', () => {
  it('treats a synchronous throw as a failed attempt', async () => {
    const fn = vi.fn((attempt: number) => {
      if (attempt === 1) throw new Error('sync');
      return 'ok';
    });
    await expect(retry(fn, { maxAttempts: 3, ...base })).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('treats a rejected promise as a failed attempt', async () => {
    const fn = vi.fn(async (attempt: number) => {
      if (attempt === 1) throw new Error('async');
      return 'ok';
    });
    await expect(retry(fn, { maxAttempts: 3, ...base })).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledTimes(2);
  });
});

describe('rule 3: retry bounds (maxAttempts and shouldRetry)', () => {
  it('makes at most maxAttempts attempts in total, including the first', async () => {
    const fn = alwaysFails();
    await expect(retry(fn, { maxAttempts: 3, ...base })).rejects.toThrow('fail 3');
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it('does not retry when shouldRetry returns false', async () => {
    const fn = alwaysFails(() => new Error('fatal'));
    await expect(retry(fn, { maxAttempts: 5, ...base, shouldRetry: () => false })).rejects.toThrow('fatal');
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('passes the error and the failed attempt number to shouldRetry', async () => {
    const err1 = new Error('e1');
    const err2 = new Error('e2');
    const fn = vi.fn(async (attempt: number) => {
      if (attempt > RUNAWAY_GUARD) return 'runaway';
      throw attempt === 1 ? err1 : err2;
    });
    const shouldRetry = vi.fn(() => true);
    await expect(retry(fn, { maxAttempts: 2, ...base, shouldRetry })).rejects.toBe(err2);
    expect(shouldRetry.mock.calls).toEqual([[err1, 1]]);
  });

  it('stops when shouldRetry returns false for a later failure', async () => {
    const fn = alwaysFails();
    await expect(
      retry(fn, { maxAttempts: 10, ...base, shouldRetry: (_e, a) => a < 2 }),
    ).rejects.toThrow('fail 2');
    expect(fn).toHaveBeenCalledTimes(2);
  });
});

describe('rule 6: rejects with the last attempt error when no retry happens', () => {
  it('rejects with the error of the final attempt', async () => {
    const fn = alwaysFails();
    await expect(retry(fn, { maxAttempts: 4, ...base })).rejects.toThrow('fail 4');
  });

  it('does not wait after the last attempt', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const fn = alwaysFails();
    await expect(retry(fn, { maxAttempts: 3, baseDelayMs: 100, maxDelayMs: 1000, sleep })).rejects.toThrow('fail 3');
    expect(sleep).toHaveBeenCalledTimes(2);
  });
});

describe('rule 4: exponential delay min(maxDelayMs, baseDelayMs * factor^(n - 1))', () => {
  it('waits base, base*2, base*4, ... with the default factor of 2', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const fn = alwaysFails();
    await expect(retry(fn, { maxAttempts: 4, baseDelayMs: 100, maxDelayMs: 10_000, sleep })).rejects.toThrow('fail 4');
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 200, 400]);
  });

  it('uses the given factor', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const fn = alwaysFails();
    await expect(
      retry(fn, { maxAttempts: 4, baseDelayMs: 10, maxDelayMs: 10_000, factor: 3, sleep }),
    ).rejects.toThrow('fail 4');
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([10, 30, 90]);
  });

  it('caps every delay at maxDelayMs', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const fn = alwaysFails();
    await expect(retry(fn, { maxAttempts: 6, baseDelayMs: 100, maxDelayMs: 300, sleep })).rejects.toThrow('fail 6');
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 200, 300, 300, 300]);
  });
});

describe('rule 7: validates options before the first attempt', () => {
  const valid = { maxAttempts: 3, baseDelayMs: 10, maxDelayMs: 100, factor: 2, sleep: noSleep };

  it.each([
    ['maxAttempts is 0', { maxAttempts: 0 }],
    ['maxAttempts is negative', { maxAttempts: -1 }],
    ['maxAttempts is not an integer', { maxAttempts: 1.5 }],
    ['maxAttempts is NaN', { maxAttempts: NaN }],
    ['maxAttempts is Infinity', { maxAttempts: Infinity }],
    ['baseDelayMs is negative', { baseDelayMs: -1 }],
    ['baseDelayMs is NaN', { baseDelayMs: NaN }],
    ['baseDelayMs is Infinity', { baseDelayMs: Infinity }],
    ['maxDelayMs is negative', { maxDelayMs: -1 }],
    ['maxDelayMs is Infinity', { maxDelayMs: Infinity }],
    ['factor is less than 1', { factor: 0.5 }],
    ['factor is NaN', { factor: NaN }],
    ['factor is Infinity', { factor: Infinity }],
  ])('rejects with RangeError without calling fn when %s', async (_label, overrides) => {
    const fn = vi.fn(async () => 'should not run');
    const promise = retry(fn, { ...valid, ...overrides });
    await expect(promise).rejects.toBeInstanceOf(RangeError);
    expect(fn).not.toHaveBeenCalled();
  });

  it('accepts boundary values: maxAttempts 1, zero delays, factor 1', async () => {
    const fn = vi.fn(async () => 'ok');
    await expect(
      retry(fn, { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0, factor: 1, sleep: noSleep }),
    ).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledTimes(1);
  });
});

describe('rule 5: waits via options.sleep, otherwise setTimeout', () => {
  it('uses options.sleep when given and never touches setTimeout', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const setTimeoutSpy = vi.spyOn(globalThis, 'setTimeout');
    try {
      const fn = alwaysFails();
      await expect(retry(fn, { maxAttempts: 2, baseDelayMs: 5, maxDelayMs: 50, sleep })).rejects.toThrow('fail 2');
      expect(sleep).toHaveBeenCalledWith(5);
      expect(setTimeoutSpy).not.toHaveBeenCalled();
    } finally {
      setTimeoutSpy.mockRestore();
    }
  });

  it('falls back to setTimeout when no sleep is given', async () => {
    vi.useFakeTimers();
    try {
      const fn = vi.fn(async (attempt: number) => {
        if (attempt === 1) throw new Error('first');
        return 'ok';
      });
      const promise = retry(fn, { maxAttempts: 2, baseDelayMs: 1000, maxDelayMs: 5000 });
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
