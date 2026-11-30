import { describe, it, expect, vi, afterEach } from 'vitest';
import { retry } from '../src/index';

// Records requested sleeps instead of waiting in real time.
function recorder() {
  const delays: number[] = [];
  const sleep = async (ms: number) => {
    delays.push(ms);
  };
  return { delays, sleep };
}

// Runs retry() and normalises a synchronous throw or a rejection into one promise result.
async function settle<T>(p: () => Promise<T>): Promise<{ ok: true; value: T } | { ok: false; error: unknown }> {
  try {
    return { ok: true, value: await p() };
  } catch (error) {
    return { ok: false, error };
  }
}

// A fn that fails `failures` times with distinct errors, then succeeds with 'done'.
function failingThen(failures: number) {
  const calls: number[] = [];
  const fn = async (attempt: number) => {
    calls.push(attempt);
    if (attempt <= failures) throw new Error(`fail ${attempt}`);
    return 'done';
  };
  return { fn, calls };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('success path', () => {
  it('returns the value of a successful first attempt without sleeping', async () => {
    const { delays, sleep } = recorder();
    const fn = vi.fn(async () => 42);
    await expect(retry(fn, { maxAttempts: 3, baseDelayMs: 10, maxDelayMs: 100, sleep })).resolves.toBe(42);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(delays).toEqual([]);
  });

  it('returns the value of a later attempt that succeeds', async () => {
    const { delays, sleep } = recorder();
    const { fn, calls } = failingThen(2);
    await expect(retry(fn, { maxAttempts: 5, baseDelayMs: 10, maxDelayMs: 100, sleep })).resolves.toBe('done');
    expect(calls).toEqual([1, 2, 3]);
    expect(delays).toEqual([10, 20]);
  });

  it('passes 1-based attempt numbers to fn', async () => {
    const { fn, calls } = failingThen(2);
    await retry(fn, { maxAttempts: 3, baseDelayMs: 0, maxDelayMs: 0, sleep: async () => {} });
    expect(calls).toEqual([1, 2, 3]);
  });

  it('retries a fn that throws synchronously', async () => {
    const { delays, sleep } = recorder();
    let n = 0;
    const fn = (attempt: number) => {
      n++;
      if (attempt < 2) throw new Error('sync boom');
      return 'ok';
    };
    await expect(retry(fn, { maxAttempts: 3, baseDelayMs: 5, maxDelayMs: 50, sleep })).resolves.toBe('ok');
    expect(n).toBe(2);
    expect(delays).toEqual([5]);
  });
});

describe('backoff timing', () => {
  it('waits exactly baseDelayMs after the first failure', async () => {
    const { delays, sleep } = recorder();
    const { fn } = failingThen(1);
    await retry(fn, { maxAttempts: 2, baseDelayMs: 37, maxDelayMs: 1000, sleep });
    expect(delays[0]).toBe(37);
  });

  it('multiplies the wait by factor after each failure', async () => {
    const { delays, sleep } = recorder();
    const { fn } = failingThen(3);
    await retry(fn, { maxAttempts: 4, baseDelayMs: 100, maxDelayMs: 100000, factor: 3, sleep });
    expect(delays).toEqual([100, 300, 900]);
  });

  it('uses factor 2 by default', async () => {
    const { delays, sleep } = recorder();
    const { fn } = failingThen(3);
    await retry(fn, { maxAttempts: 4, baseDelayMs: 10, maxDelayMs: 100000, sleep });
    expect(delays).toEqual([10, 20, 40]);
  });

  it('never waits more than maxDelayMs', async () => {
    const { delays, sleep } = recorder();
    const { fn } = failingThen(4);
    await retry(fn, { maxAttempts: 5, baseDelayMs: 100, maxDelayMs: 250, sleep });
    expect(delays).toEqual([100, 200, 250, 250]);
  });

  it('caps at maxDelayMs even when the uncapped value is huge', async () => {
    const { delays, sleep } = recorder();
    const { fn } = failingThen(2000);
    await retry(fn, { maxAttempts: 2001, baseDelayMs: 1, maxDelayMs: 500, sleep });
    expect(delays.length).toBe(2000);
    for (const d of delays) {
      expect(Number.isFinite(d)).toBe(true);
      expect(d).toBeLessThanOrEqual(500);
    }
    expect(delays[delays.length - 1]).toBe(500);
  });

  it('produces finite, zero waits when baseDelayMs is 0 and many attempts are made', async () => {
    const { delays, sleep } = recorder();
    const { fn } = failingThen(1100);
    await retry(fn, { maxAttempts: 1101, baseDelayMs: 0, maxDelayMs: 10, sleep });
    expect(delays.length).toBe(1100);
    for (const d of delays) {
      expect(d).toBe(0);
    }
  });

  it('honours a wait longer than the 32-bit setTimeout limit with the default sleep', async () => {
    vi.useFakeTimers();
    const fn = vi
      .fn<(attempt: number) => Promise<string>>()
      .mockRejectedValueOnce(new Error('first'))
      .mockResolvedValue('ok');
    const promise = retry(fn, { maxAttempts: 2, baseDelayMs: 3_000_000_000, maxDelayMs: 3_000_000_000 });
    await vi.advanceTimersByTimeAsync(1000);
    expect(fn).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(3_000_000_000);
    await expect(promise).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledTimes(2);
  });
});

describe('giving up', () => {
  it('makes exactly maxAttempts attempts in total when every attempt fails', async () => {
    const { delays, sleep } = recorder();
    const { fn, calls } = failingThen(100);
    await expect(retry(fn, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 10, sleep })).rejects.toThrow('fail 3');
    expect(calls).toEqual([1, 2, 3]);
    expect(delays.length).toBe(2);
  });

  it('does not sleep after the final failed attempt', async () => {
    const { delays, sleep } = recorder();
    const { fn } = failingThen(100);
    await expect(retry(fn, { maxAttempts: 2, baseDelayMs: 7, maxDelayMs: 100, sleep })).rejects.toThrow();
    expect(delays).toEqual([7]);
  });

  it('with maxAttempts 1 makes one attempt, no retry and no sleep', async () => {
    const { delays, sleep } = recorder();
    const { fn, calls } = failingThen(100);
    await expect(retry(fn, { maxAttempts: 1, baseDelayMs: 5, maxDelayMs: 50, sleep })).rejects.toThrow('fail 1');
    expect(calls).toEqual([1]);
    expect(delays).toEqual([]);
  });

  it('rethrows the last error, not the first', async () => {
    const { delays, sleep } = recorder();
    const errors = [new Error('a'), new Error('b'), new Error('c')];
    const fn = async (attempt: number) => {
      throw errors[attempt - 1];
    };
    const result = await settle(() => retry(fn, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 10, sleep }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toBe(errors[2]);
    expect(delays.length).toBe(2);
  });

  it('rethrows non-Error rejection values unchanged', async () => {
    const { sleep } = recorder();
    const thrown = { code: 503 };
    const fn = async () => {
      throw thrown;
    };
    const result = await settle(() => retry(fn, { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: 1, sleep }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toBe(thrown);
  });
});

describe('shouldRetry', () => {
  it('stops immediately when it returns false, rethrowing that error without sleeping', async () => {
    const { delays, sleep } = recorder();
    const fatal = new Error('fatal');
    let n = 0;
    const fn = async () => {
      n++;
      throw fatal;
    };
    const result = await settle(() =>
      retry(fn, { maxAttempts: 5, baseDelayMs: 1, maxDelayMs: 10, shouldRetry: () => false, sleep }),
    );
    expect(n).toBe(1);
    expect(delays).toEqual([]);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toBe(fatal);
  });

  it('receives the error and the failed attempt number', async () => {
    const { sleep } = recorder();
    const { fn } = failingThen(100);
    const shouldRetry = vi.fn(() => true);
    await expect(retry(fn, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 10, shouldRetry, sleep })).rejects.toThrow();
    expect(shouldRetry).toHaveBeenCalledTimes(2);
    expect(shouldRetry.mock.calls[0]).toEqual([new Error('fail 1'), 1]);
    expect(shouldRetry.mock.calls[1]).toEqual([new Error('fail 2'), 2]);
  });

  it('is not consulted after the final allowed attempt', async () => {
    const { sleep } = recorder();
    const { fn } = failingThen(100);
    const shouldRetry = vi.fn(() => true);
    await expect(retry(fn, { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: 10, shouldRetry, sleep })).rejects.toThrow();
    expect(shouldRetry).toHaveBeenCalledTimes(1);
  });

  it('can stop on a later attempt after earlier retries', async () => {
    const { delays, sleep } = recorder();
    const { fn, calls } = failingThen(100);
    await expect(
      retry(fn, { maxAttempts: 10, baseDelayMs: 1, maxDelayMs: 10, shouldRetry: (_e, attempt) => attempt < 3, sleep }),
    ).rejects.toThrow('fail 3');
    expect(calls).toEqual([1, 2, 3]);
    expect(delays).toEqual([1, 2]);
  });
});

describe('invalid options', () => {
  const base = { maxAttempts: 3, baseDelayMs: 10, maxDelayMs: 100 };
  const invalid: Array<[string, Record<string, unknown>]> = [
    ['maxAttempts 0', { maxAttempts: 0 }],
    ['maxAttempts -1', { maxAttempts: -1 }],
    ['maxAttempts 1.5', { maxAttempts: 1.5 }],
    ['maxAttempts NaN', { maxAttempts: NaN }],
    ['maxAttempts Infinity', { maxAttempts: Infinity }],
    ['baseDelayMs -1', { baseDelayMs: -1 }],
    ['baseDelayMs NaN', { baseDelayMs: NaN }],
    ['baseDelayMs Infinity', { baseDelayMs: Infinity }],
    ['maxDelayMs -1', { maxDelayMs: -1 }],
    ['maxDelayMs NaN', { maxDelayMs: NaN }],
    ['maxDelayMs Infinity', { maxDelayMs: Infinity }],
    ['factor 0.5', { factor: 0.5 }],
    ['factor 0', { factor: 0 }],
    ['factor NaN', { factor: NaN }],
    ['factor Infinity', { factor: Infinity }],
  ];

  for (const [label, override] of invalid) {
    it(`rejects ${label} with a RangeError before calling fn`, async () => {
      const { delays, sleep } = recorder();
      const fn = vi.fn(async () => 'x');
      const result = await settle(() => retry(fn, { ...base, ...override, sleep } as any));
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error).toBeInstanceOf(RangeError);
      expect(fn).not.toHaveBeenCalled();
      expect(delays).toEqual([]);
    });
  }

  it('accepts the boundary values maxAttempts 1, baseDelayMs 0, maxDelayMs 0, factor 1', async () => {
    const { sleep } = recorder();
    const fn = vi.fn(async () => 'x');
    await expect(retry(fn, { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0, factor: 1, sleep })).resolves.toBe('x');
    expect(fn).toHaveBeenCalledTimes(1);
  });
});

describe('concurrency', () => {
  it('keeps the attempt counter independent for overlapping calls', async () => {
    const { sleep } = recorder();
    const a = failingThen(1);
    const b = failingThen(2);
    const [ra, rb] = await Promise.all([
      retry(a.fn, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 1, sleep }),
      retry(b.fn, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 1, sleep }),
    ]);
    expect(ra).toBe('done');
    expect(rb).toBe('done');
    expect(a.calls).toEqual([1, 2]);
    expect(b.calls).toEqual([1, 2, 3]);
  });
});
