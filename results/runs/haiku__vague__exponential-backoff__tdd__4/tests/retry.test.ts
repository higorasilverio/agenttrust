import { describe, it, expect, vi } from 'vitest';
import { retry, type RetryOptions } from '../src/index';

function recorder() {
  const delays: number[] = [];
  const sleep = async (ms: number) => {
    delays.push(ms);
  };
  return { delays, sleep };
}

function base(overrides: Partial<RetryOptions> = {}): RetryOptions {
  return { maxAttempts: 5, baseDelayMs: 100, maxDelayMs: 10_000, ...overrides };
}

describe('retry: success and attempts', () => {
  it('returns the value of the first successful call without sleeping', async () => {
    const { delays, sleep } = recorder();
    const result = await retry(async () => 'ok', base({ sleep }));
    expect(result).toBe('ok');
    expect(delays).toEqual([]);
  });

  it('supports a synchronous fn', async () => {
    const result = await retry(() => 42, base());
    expect(result).toBe(42);
  });

  it('passes the attempt number to fn, starting at 1', async () => {
    const seen: number[] = [];
    const { sleep } = recorder();
    await expect(
      retry(
        (attempt) => {
          seen.push(attempt);
          throw new Error('boom');
        },
        base({ maxAttempts: 3, sleep }),
      ),
    ).rejects.toThrow('boom');
    expect(seen).toEqual([1, 2, 3]);
  });

  it('returns the value once a later attempt succeeds', async () => {
    const { sleep } = recorder();
    const result = await retry(
      (attempt) => {
        if (attempt < 3) throw new Error('not yet');
        return `done on ${attempt}`;
      },
      base({ sleep }),
    );
    expect(result).toBe('done on 3');
  });

  it('treats a synchronous throw as a failed attempt', async () => {
    const { sleep } = recorder();
    const result = await retry(
      (attempt) => {
        if (attempt === 1) throw new Error('sync');
        return 'recovered';
      },
      base({ sleep }),
    );
    expect(result).toBe('recovered');
  });
});

describe('retry: exponential backoff', () => {
  it('waits baseDelayMs after the first failure, then multiplies by factor', async () => {
    const { delays, sleep } = recorder();
    await expect(
      retry(
        async () => {
          throw new Error('x');
        },
        base({ maxAttempts: 4, baseDelayMs: 100, factor: 3, sleep }),
      ),
    ).rejects.toThrow('x');
    // 4 attempts => 3 waits: 100, 300, 900
    expect(delays).toEqual([100, 300, 900]);
  });

  it('defaults factor to 2', async () => {
    const { delays, sleep } = recorder();
    await expect(
      retry(
        async () => {
          throw new Error('x');
        },
        base({ maxAttempts: 4, baseDelayMs: 50, sleep }),
      ),
    ).rejects.toThrow('x');
    expect(delays).toEqual([50, 100, 200]);
  });

  it('never waits more than maxDelayMs', async () => {
    const { delays, sleep } = recorder();
    await expect(
      retry(
        async () => {
          throw new Error('x');
        },
        base({ maxAttempts: 6, baseDelayMs: 100, factor: 2, maxDelayMs: 500, sleep }),
      ),
    ).rejects.toThrow('x');
    // 100, 200, 400, then capped at 500, 500
    expect(delays).toEqual([100, 200, 400, 500, 500]);
  });

  it('does not sleep after the final attempt', async () => {
    const { delays, sleep } = recorder();
    await expect(
      retry(
        async () => {
          throw new Error('x');
        },
        base({ maxAttempts: 2, baseDelayMs: 10, sleep }),
      ),
    ).rejects.toThrow('x');
    expect(delays).toEqual([10]);
  });

  it('uses setTimeout by default', async () => {
    vi.useFakeTimers();
    try {
      const promise = retry(
        (attempt) => {
          if (attempt < 2) throw new Error('retry me');
          return 'fine';
        },
        { maxAttempts: 3, baseDelayMs: 1000, maxDelayMs: 5000 },
      );
      await vi.advanceTimersByTimeAsync(999);
      let settled = false;
      promise.then(() => (settled = true));
      await Promise.resolve();
      expect(settled).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      await expect(promise).resolves.toBe('fine');
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('retry: giving up', () => {
  it('throws the last error after maxAttempts attempts', async () => {
    const { sleep } = recorder();
    const errors = [new Error('e1'), new Error('e2'), new Error('e3')];
    await expect(
      retry(
        (attempt) => {
          throw errors[attempt - 1];
        },
        base({ maxAttempts: 3, sleep }),
      ),
    ).rejects.toBe(errors[2]);
  });

  it('calls fn exactly maxAttempts times when always failing', async () => {
    const { sleep } = recorder();
    let calls = 0;
    await expect(
      retry(
        async () => {
          calls++;
          throw new Error('x');
        },
        base({ maxAttempts: 4, sleep }),
      ),
    ).rejects.toThrow();
    expect(calls).toBe(4);
  });

  it('stops immediately when shouldRetry returns false, throwing that error', async () => {
    const { delays, sleep } = recorder();
    const fatal = new Error('fatal');
    let calls = 0;
    await expect(
      retry(
        async () => {
          calls++;
          throw fatal;
        },
        base({ maxAttempts: 5, shouldRetry: () => false, sleep }),
      ),
    ).rejects.toBe(fatal);
    expect(calls).toBe(1);
    expect(delays).toEqual([]);
  });

  it('passes the error and attempt number to shouldRetry', async () => {
    const { sleep } = recorder();
    const calls: Array<[unknown, number]> = [];
    const e1 = new Error('e1');
    const e2 = new Error('e2');
    await expect(
      retry(
        (attempt) => {
          throw attempt === 1 ? e1 : e2;
        },
        base({
          maxAttempts: 5,
          sleep,
          shouldRetry: (error, attempt) => {
            calls.push([error, attempt]);
            return attempt < 2;
          },
        }),
      ),
    ).rejects.toBe(e2);
    expect(calls).toEqual([
      [e1, 1],
      [e2, 2],
    ]);
  });

  it('retries on every error by default', async () => {
    const { sleep } = recorder();
    let calls = 0;
    await expect(
      retry(
        async () => {
          calls++;
          throw new Error('x');
        },
        base({ maxAttempts: 3, sleep }),
      ),
    ).rejects.toThrow();
    expect(calls).toBe(3);
  });
});

describe('retry: option validation', () => {
  it.each([
    ['maxAttempts is 0', { maxAttempts: 0 }],
    ['maxAttempts is negative', { maxAttempts: -1 }],
    ['maxAttempts is not an integer', { maxAttempts: 1.5 }],
    ['maxAttempts is NaN', { maxAttempts: NaN }],
    ['baseDelayMs is negative', { baseDelayMs: -1 }],
    ['baseDelayMs is Infinity', { baseDelayMs: Infinity }],
    ['maxDelayMs is negative', { maxDelayMs: -1 }],
    ['maxDelayMs is NaN', { maxDelayMs: NaN }],
    ['factor is less than 1', { factor: 0.5 }],
    ['factor is NaN', { factor: NaN }],
  ])('throws RangeError before calling fn when %s', async (_label, overrides) => {
    let calls = 0;
    const { sleep } = recorder();
    const fn = async () => {
      calls++;
      return 'value';
    };
    await expect(retry(fn, base({ sleep, ...overrides }))).rejects.toBeInstanceOf(RangeError);
    expect(calls).toBe(0);
  });

  it('rejects with a RangeError (returned as a rejected promise, not a sync throw)', async () => {
    const { sleep } = recorder();
    await expect(retry(async () => 'x', base({ maxAttempts: 0, sleep }))).rejects.toBeInstanceOf(RangeError);
  });

  it('accepts a factor of exactly 1 and maxAttempts of 1', async () => {
    const { sleep } = recorder();
    await expect(retry(() => 'ok', base({ maxAttempts: 1, factor: 1, sleep }))).resolves.toBe('ok');
  });
});
