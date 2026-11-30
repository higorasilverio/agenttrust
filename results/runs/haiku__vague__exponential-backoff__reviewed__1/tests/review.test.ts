import { describe, it, expect, vi } from 'vitest';
import { retry } from '../src/index';

// Helper: a sleep that records requested delays instead of waiting.
function recordingSleep() {
  const delays: number[] = [];
  const sleep = vi.fn(async (ms: number) => {
    delays.push(ms);
  });
  return { sleep, delays };
}

const alwaysFail = (label = 'boom') => () => {
  throw new Error(label);
};

describe('retry: attempt numbering', () => {
  it('passes attempt 1 to fn on the first try', async () => {
    const fn = vi.fn(async () => 'ok');
    await retry(fn, { maxAttempts: 3, baseDelayMs: 0, maxDelayMs: 0 });
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenCalledWith(1);
  });

  it('passes incrementing attempt numbers 1, 2, 3 on successive tries', async () => {
    const seen: number[] = [];
    const { sleep } = recordingSleep();
    await expect(
      retry(
        (attempt) => {
          seen.push(attempt);
          throw new Error('nope');
        },
        { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 10, sleep },
      ),
    ).rejects.toThrow('nope');
    expect(seen).toEqual([1, 2, 3]);
  });
});

describe('retry: return value', () => {
  it('resolves with the value returned by fn when it succeeds', async () => {
    await expect(
      retry(async () => 42, { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0 }),
    ).resolves.toBe(42);
  });

  it('resolves with the value of a later successful attempt', async () => {
    const { sleep } = recordingSleep();
    const result = await retry(
      (attempt) => {
        if (attempt < 3) throw new Error('not yet');
        return 'done';
      },
      { maxAttempts: 5, baseDelayMs: 1, maxDelayMs: 10, sleep },
    );
    expect(result).toBe('done');
  });

  it('handles a synchronous throw from fn as a failed attempt', async () => {
    const { sleep } = recordingSleep();
    const fn = vi
      .fn<(attempt: number) => string>()
      .mockImplementationOnce(() => {
        throw new Error('sync');
      })
      .mockReturnValueOnce('recovered');
    await expect(
      retry(fn, { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: 10, sleep }),
    ).resolves.toBe('recovered');
    expect(fn).toHaveBeenCalledTimes(2);
  });
});

describe('retry: maxAttempts', () => {
  it('calls fn exactly maxAttempts times total when it always fails', async () => {
    const { sleep } = recordingSleep();
    const fn = vi.fn(alwaysFail());
    await expect(
      retry(fn, { maxAttempts: 4, baseDelayMs: 1, maxDelayMs: 10, sleep }),
    ).rejects.toThrow('boom');
    expect(fn).toHaveBeenCalledTimes(4);
  });

  it('with maxAttempts 1 calls fn once and never sleeps', async () => {
    const { sleep } = recordingSleep();
    const fn = vi.fn(alwaysFail());
    await expect(
      retry(fn, { maxAttempts: 1, baseDelayMs: 1, maxDelayMs: 10, sleep }),
    ).rejects.toThrow('boom');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('does not sleep after the final failed attempt', async () => {
    const { sleep, delays } = recordingSleep();
    await expect(
      retry(alwaysFail(), { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 100, sleep }),
    ).rejects.toThrow('boom');
    // 3 attempts -> only 2 waits between them.
    expect(delays).toHaveLength(2);
  });

  it('rethrows the last error when attempts are exhausted', async () => {
    const { sleep } = recordingSleep();
    let n = 0;
    const fn = () => {
      n += 1;
      throw new Error(`err-${n}`);
    };
    await expect(
      retry(fn, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 10, sleep }),
    ).rejects.toThrow('err-3');
  });

  it('rejects maxAttempts of 0 with RangeError', async () => {
    await expect(
      retry(async () => 1, { maxAttempts: 0, baseDelayMs: 0, maxDelayMs: 0 }),
    ).rejects.toBeInstanceOf(RangeError);
  });

  it('rejects a non-integer maxAttempts with RangeError', async () => {
    await expect(
      retry(async () => 1, { maxAttempts: 2.5, baseDelayMs: 0, maxDelayMs: 0 }),
    ).rejects.toBeInstanceOf(RangeError);
  });

  it('rejects an infinite maxAttempts with RangeError', async () => {
    await expect(
      retry(async () => 1, { maxAttempts: Infinity, baseDelayMs: 0, maxDelayMs: 0 }),
    ).rejects.toBeInstanceOf(RangeError);
  });
});

describe('retry: exponential backoff delays', () => {
  it('waits baseDelayMs before the first retry', async () => {
    const { sleep, delays } = recordingSleep();
    await expect(
      retry(alwaysFail(), { maxAttempts: 2, baseDelayMs: 100, maxDelayMs: 10000, sleep }),
    ).rejects.toThrow('boom');
    expect(delays[0]).toBe(100);
  });

  it('multiplies the wait by factor after each failure (default factor 2)', async () => {
    const { sleep, delays } = recordingSleep();
    await expect(
      retry(alwaysFail(), { maxAttempts: 5, baseDelayMs: 100, maxDelayMs: 100000, sleep }),
    ).rejects.toThrow('boom');
    expect(delays).toEqual([100, 200, 400, 800]);
  });

  it('uses a custom factor', async () => {
    const { sleep, delays } = recordingSleep();
    await expect(
      retry(alwaysFail(), { maxAttempts: 4, baseDelayMs: 10, maxDelayMs: 100000, factor: 3, sleep }),
    ).rejects.toThrow('boom');
    expect(delays).toEqual([10, 30, 90]);
  });

  it('factor 1 keeps the wait constant', async () => {
    const { sleep, delays } = recordingSleep();
    await expect(
      retry(alwaysFail(), { maxAttempts: 4, baseDelayMs: 50, maxDelayMs: 1000, factor: 1, sleep }),
    ).rejects.toThrow('boom');
    expect(delays).toEqual([50, 50, 50]);
  });

  it('caps every wait at maxDelayMs', async () => {
    const { sleep, delays } = recordingSleep();
    await expect(
      retry(alwaysFail(), { maxAttempts: 6, baseDelayMs: 100, maxDelayMs: 300, sleep }),
    ).rejects.toThrow('boom');
    // 100, 200, 400->300, 800->300, 1600->300
    expect(delays).toEqual([100, 200, 300, 300, 300]);
  });

  it('caps the first wait when baseDelayMs exceeds maxDelayMs', async () => {
    const { sleep, delays } = recordingSleep();
    await expect(
      retry(alwaysFail(), { maxAttempts: 2, baseDelayMs: 500, maxDelayMs: 200, sleep }),
    ).rejects.toThrow('boom');
    expect(delays).toEqual([200]);
  });

  it('never produces a NaN or non-finite wait, even after many attempts with baseDelayMs 0', async () => {
    // 0 * Infinity would be NaN if factor^(n-1) overflows; the wait must stay a finite number.
    const { sleep, delays } = recordingSleep();
    await expect(
      retry(alwaysFail(), { maxAttempts: 1100, baseDelayMs: 0, maxDelayMs: 1000, factor: 2, sleep }),
    ).rejects.toThrow('boom');
    expect(delays.every((d) => Number.isFinite(d))).toBe(true);
  });

  it('never produces a non-finite wait with a large factor and many attempts', async () => {
    const { sleep, delays } = recordingSleep();
    await expect(
      retry(alwaysFail(), { maxAttempts: 1100, baseDelayMs: 1, maxDelayMs: 1000, factor: 2, sleep }),
    ).rejects.toThrow('boom');
    expect(delays.every((d) => Number.isFinite(d) && d <= 1000)).toBe(true);
  });
});

describe('retry: shouldRetry', () => {
  it('stops immediately when shouldRetry returns false and rethrows the last error', async () => {
    const { sleep } = recordingSleep();
    const fn = vi.fn(alwaysFail('fatal'));
    await expect(
      retry(fn, {
        maxAttempts: 5,
        baseDelayMs: 1,
        maxDelayMs: 10,
        shouldRetry: () => false,
        sleep,
      }),
    ).rejects.toThrow('fatal');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('passes the error and the failed attempt number to shouldRetry', async () => {
    const { sleep } = recordingSleep();
    const err = new Error('specific');
    const shouldRetry = vi.fn(() => true);
    await expect(
      retry(
        () => {
          throw err;
        },
        { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: 10, shouldRetry, sleep },
      ),
    ).rejects.toBe(err);
    expect(shouldRetry).toHaveBeenCalledTimes(1);
    expect(shouldRetry).toHaveBeenCalledWith(err, 1);
  });

  it('retries until shouldRetry says no, then rethrows that error', async () => {
    const { sleep } = recordingSleep();
    const fn = vi.fn(alwaysFail('transient'));
    let calls = 0;
    await expect(
      retry(fn, {
        maxAttempts: 10,
        baseDelayMs: 1,
        maxDelayMs: 10,
        shouldRetry: () => {
          calls += 1;
          return calls < 3;
        },
        sleep,
      }),
    ).rejects.toThrow('transient');
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it('rethrows the same error object that fn threw', async () => {
    const { sleep } = recordingSleep();
    const err = new Error('identity');
    await expect(
      retry(
        () => {
          throw err;
        },
        { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: 10, sleep },
      ),
    ).rejects.toBe(err);
  });

  it('preserves non-Error thrown values for shouldRetry and the caller', async () => {
    const { sleep } = recordingSleep();
    const shouldRetry = vi.fn(() => false);
    await expect(
      retry(
        () => {
          throw 'a string';
        },
        { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 10, shouldRetry, sleep },
      ),
    ).rejects.toBe('a string');
    expect(shouldRetry).toHaveBeenCalledWith('a string', 1);
  });
});

describe('retry: invalid options fail before any work', () => {
  const badOptions: Array<[string, object]> = [
    ['maxAttempts negative', { maxAttempts: -1, baseDelayMs: 0, maxDelayMs: 0 }],
    ['maxAttempts NaN', { maxAttempts: NaN, baseDelayMs: 0, maxDelayMs: 0 }],
    ['baseDelayMs negative', { maxAttempts: 1, baseDelayMs: -1, maxDelayMs: 0 }],
    ['baseDelayMs NaN', { maxAttempts: 1, baseDelayMs: NaN, maxDelayMs: 0 }],
    ['baseDelayMs Infinity', { maxAttempts: 1, baseDelayMs: Infinity, maxDelayMs: 0 }],
    ['maxDelayMs negative', { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: -5 }],
    ['maxDelayMs NaN', { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: NaN }],
    ['maxDelayMs Infinity', { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: Infinity }],
    ['factor below 1', { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0, factor: 0.5 }],
    ['factor NaN', { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0, factor: NaN }],
    ['factor Infinity', { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0, factor: Infinity }],
  ];

  for (const [name, opts] of badOptions) {
    it(`rejects with RangeError when ${name}, without calling fn or sleep`, async () => {
      const fn = vi.fn(async () => 1);
      const sleep = vi.fn(async () => {});
      await expect(
        retry(fn, { ...(opts as { maxAttempts: number; baseDelayMs: number; maxDelayMs: number }), sleep }),
      ).rejects.toBeInstanceOf(RangeError);
      expect(fn).not.toHaveBeenCalled();
      expect(sleep).not.toHaveBeenCalled();
    });
  }
});

describe('retry: concurrency', () => {
  it('runs independent retry calls without sharing state', async () => {
    const { sleep: sleepA } = recordingSleep();
    const { sleep: sleepB } = recordingSleep();
    const a = retry(
      (attempt) => {
        if (attempt < 2) throw new Error('a');
        return 'A';
      },
      { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 10, sleep: sleepA },
    );
    const b = retry(async () => 'B', { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 10, sleep: sleepB });
    await expect(Promise.all([a, b])).resolves.toEqual(['A', 'B']);
  });
});
