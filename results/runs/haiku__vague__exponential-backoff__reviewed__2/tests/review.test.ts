import { describe, it, expect, vi, afterEach } from 'vitest';
import { retry } from '../src/index';

// Helper: a sleep stub that records requested delays without waiting.
function recordingSleep() {
  const delays: number[] = [];
  const sleep = async (ms: number) => {
    delays.push(ms);
  };
  return { delays, sleep };
}

// Helper: an fn that fails `failures` times, then succeeds with `value`.
function failThenSucceed(failures: number, value = 'ok') {
  const calls: number[] = [];
  const fn = async (attempt: number) => {
    calls.push(attempt);
    if (calls.length <= failures) {
      throw new Error(`fail ${calls.length}`);
    }
    return value;
  };
  return { fn, calls };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('retry: backoff delays', () => {
  it('waits baseDelayMs before the first retry', async () => {
    const { delays, sleep } = recordingSleep();
    const { fn } = failThenSucceed(1);
    await retry(fn, { maxAttempts: 3, baseDelayMs: 100, maxDelayMs: 10_000, sleep });
    expect(delays[0]).toBe(100);
  });

  it('multiplies the delay by factor after each failure', async () => {
    const { delays, sleep } = recordingSleep();
    const { fn } = failThenSucceed(3);
    await retry(fn, { maxAttempts: 4, baseDelayMs: 100, maxDelayMs: 10_000, factor: 3, sleep });
    expect(delays).toEqual([100, 300, 900]);
  });

  it('uses a default factor of 2', async () => {
    const { delays, sleep } = recordingSleep();
    const { fn } = failThenSucceed(3);
    await retry(fn, { maxAttempts: 4, baseDelayMs: 100, maxDelayMs: 10_000, sleep });
    expect(delays).toEqual([100, 200, 400]);
  });

  it('never waits longer than maxDelayMs', async () => {
    const { delays, sleep } = recordingSleep();
    const { fn } = failThenSucceed(4);
    await retry(fn, { maxAttempts: 5, baseDelayMs: 100, maxDelayMs: 250, sleep });
    expect(delays).toEqual([100, 200, 250, 250]);
  });

  it('uses a constant delay when factor is 1', async () => {
    const { delays, sleep } = recordingSleep();
    const { fn } = failThenSucceed(3);
    await retry(fn, { maxAttempts: 4, baseDelayMs: 50, maxDelayMs: 1000, factor: 1, sleep });
    expect(delays).toEqual([50, 50, 50]);
  });

  it('caps the first delay at maxDelayMs when baseDelayMs is larger', async () => {
    const { delays, sleep } = recordingSleep();
    const { fn } = failThenSucceed(1);
    await retry(fn, { maxAttempts: 2, baseDelayMs: 500, maxDelayMs: 100, sleep });
    expect(delays).toEqual([100]);
  });

  it('does not sleep after the final failed attempt', async () => {
    const { delays, sleep } = recordingSleep();
    const { fn } = failThenSucceed(Infinity);
    await expect(retry(fn, { maxAttempts: 3, baseDelayMs: 10, maxDelayMs: 1000, sleep })).rejects.toThrow('fail 3');
    expect(delays).toHaveLength(2);
  });

  it('default sleep actually waits baseDelayMs before retrying', async () => {
    vi.useFakeTimers();
    const { fn, calls } = failThenSucceed(1);
    const promise = retry(fn, { maxAttempts: 2, baseDelayMs: 1000, maxDelayMs: 5000 });
    await vi.advanceTimersByTimeAsync(999);
    expect(calls).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    await expect(promise).resolves.toBe('ok');
    expect(calls).toHaveLength(2);
  });
});

describe('retry: attempts', () => {
  it('passes attempt numbers starting at 1', async () => {
    const { fn, calls } = failThenSucceed(2);
    await retry(fn, { maxAttempts: 5, baseDelayMs: 0, maxDelayMs: 0, sleep: async () => {} });
    expect(calls).toEqual([1, 2, 3]);
  });

  it('gives up after exactly maxAttempts total attempts', async () => {
    const { fn, calls } = failThenSucceed(Infinity);
    await expect(
      retry(fn, { maxAttempts: 3, baseDelayMs: 0, maxDelayMs: 0, sleep: async () => {} }),
    ).rejects.toThrow('fail 3');
    expect(calls).toEqual([1, 2, 3]);
  });

  it('with maxAttempts 1 calls once, does not sleep, and rejects with the error', async () => {
    const { delays, sleep } = recordingSleep();
    const { fn, calls } = failThenSucceed(Infinity);
    await expect(retry(fn, { maxAttempts: 1, baseDelayMs: 10, maxDelayMs: 10, sleep })).rejects.toThrow('fail 1');
    expect(calls).toEqual([1]);
    expect(delays).toEqual([]);
  });

  it('resolves with the value of a successful attempt', async () => {
    const { fn } = failThenSucceed(2, 'done');
    const result = await retry(fn, { maxAttempts: 5, baseDelayMs: 0, maxDelayMs: 0, sleep: async () => {} });
    expect(result).toBe('done');
  });

  it('stops calling fn once an attempt succeeds', async () => {
    const { fn, calls } = failThenSucceed(0);
    await retry(fn, { maxAttempts: 5, baseDelayMs: 0, maxDelayMs: 0, sleep: async () => {} });
    expect(calls).toEqual([1]);
  });

  it('rejects with the last error, not the first', async () => {
    const fn = async (attempt: number) => {
      throw new Error(`error ${attempt}`);
    };
    await expect(
      retry(fn, { maxAttempts: 3, baseDelayMs: 0, maxDelayMs: 0, sleep: async () => {} }),
    ).rejects.toThrow('error 3');
  });

  it('retries when fn throws synchronously', async () => {
    let n = 0;
    const fn = (attempt: number) => {
      n++;
      if (attempt < 3) throw new Error('sync boom');
      return 'sync ok';
    };
    const result = await retry(fn, { maxAttempts: 3, baseDelayMs: 0, maxDelayMs: 0, sleep: async () => {} });
    expect(result).toBe('sync ok');
    expect(n).toBe(3);
  });

  it('accepts a non-promise return value from fn', async () => {
    const result = await retry(() => 42, { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0 });
    expect(result).toBe(42);
  });
});

describe('retry: shouldRetry', () => {
  it('retries by default when shouldRetry is not given', async () => {
    const { fn, calls } = failThenSucceed(2);
    await retry(fn, { maxAttempts: 3, baseDelayMs: 0, maxDelayMs: 0, sleep: async () => {} });
    expect(calls).toHaveLength(3);
  });

  it('stops immediately when shouldRetry returns false and rejects with that error', async () => {
    const { delays, sleep } = recordingSleep();
    const { fn, calls } = failThenSucceed(Infinity);
    await expect(
      retry(fn, { maxAttempts: 5, baseDelayMs: 10, maxDelayMs: 100, shouldRetry: () => false, sleep }),
    ).rejects.toThrow('fail 1');
    expect(calls).toEqual([1]);
    expect(delays).toEqual([]);
  });

  it('passes the error and the failed attempt number to shouldRetry', async () => {
    const { fn } = failThenSucceed(Infinity);
    const shouldRetry = vi.fn(() => false);
    await expect(
      retry(fn, { maxAttempts: 5, baseDelayMs: 0, maxDelayMs: 0, shouldRetry, sleep: async () => {} }),
    ).rejects.toThrow('fail 1');
    expect(shouldRetry).toHaveBeenCalledTimes(1);
    const [error, attempt] = shouldRetry.mock.calls[0] as unknown as [unknown, number];
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toBe('fail 1');
    expect(attempt).toBe(1);
  });

  it('keeps retrying while shouldRetry returns true', async () => {
    const { fn, calls } = failThenSucceed(2);
    await retry(fn, { maxAttempts: 5, baseDelayMs: 0, maxDelayMs: 0, shouldRetry: () => true, sleep: async () => {} });
    expect(calls).toEqual([1, 2, 3]);
  });
});

describe('retry: invalid options', () => {
  const cases: [string, Record<string, unknown>][] = [
    ['maxAttempts 0', { maxAttempts: 0 }],
    ['maxAttempts negative', { maxAttempts: -1 }],
    ['maxAttempts non-integer', { maxAttempts: 1.5 }],
    ['maxAttempts NaN', { maxAttempts: NaN }],
    ['maxAttempts Infinity', { maxAttempts: Infinity }],
    ['baseDelayMs negative', { baseDelayMs: -1 }],
    ['baseDelayMs NaN', { baseDelayMs: NaN }],
    ['baseDelayMs Infinity', { baseDelayMs: Infinity }],
    ['maxDelayMs negative', { maxDelayMs: -1 }],
    ['maxDelayMs NaN', { maxDelayMs: NaN }],
    ['maxDelayMs Infinity', { maxDelayMs: Infinity }],
    ['factor below 1', { factor: 0.5 }],
    ['factor 0', { factor: 0 }],
    ['factor NaN', { factor: NaN }],
    ['factor Infinity', { factor: Infinity }],
  ];

  const base = { maxAttempts: 3, baseDelayMs: 10, maxDelayMs: 100 };

  it.each(cases)('rejects with RangeError for %s, without calling fn', async (_label, override) => {
    const fn = vi.fn(async () => 'ok');
    const sleep = vi.fn(async () => {});
    await expect(
      Promise.resolve().then(() => retry(fn, { ...base, ...override, sleep } as any)),
    ).rejects.toBeInstanceOf(RangeError);
    expect(fn).not.toHaveBeenCalled();
    expect(sleep).not.toHaveBeenCalled();
  });

  it('accepts zero for baseDelayMs and maxDelayMs', async () => {
    const { fn } = failThenSucceed(1);
    await expect(
      retry(fn, { maxAttempts: 2, baseDelayMs: 0, maxDelayMs: 0, sleep: async () => {} }),
    ).resolves.toBe('ok');
  });

  it('accepts factor exactly 1', async () => {
    const { fn } = failThenSucceed(1);
    await expect(
      retry(fn, { maxAttempts: 2, baseDelayMs: 10, maxDelayMs: 100, factor: 1, sleep: async () => {} }),
    ).resolves.toBe('ok');
  });
});

describe('retry: independence', () => {
  it('concurrent retry calls do not share attempt counters or delays', async () => {
    const a = recordingSleep();
    const b = recordingSleep();
    const fa = failThenSucceed(2, 'a');
    const fb = failThenSucceed(1, 'b');
    const [ra, rb] = await Promise.all([
      retry(fa.fn, { maxAttempts: 5, baseDelayMs: 10, maxDelayMs: 1000, sleep: a.sleep }),
      retry(fb.fn, { maxAttempts: 5, baseDelayMs: 1000, maxDelayMs: 1000, sleep: b.sleep }),
    ]);
    expect(ra).toBe('a');
    expect(rb).toBe('b');
    expect(fa.calls).toEqual([1, 2, 3]);
    expect(fb.calls).toEqual([1, 2]);
    expect(a.delays).toEqual([10, 20]);
    expect(b.delays).toEqual([1000]);
  });
});
