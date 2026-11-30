import { describe, it, expect, vi } from 'vitest';
import { retry, type RetryOptions } from '../src/index';

// Records requested sleep durations without actually waiting.
function recordingSleep() {
  const calls: number[] = [];
  const sleep = vi.fn(async (ms: number) => {
    calls.push(ms);
  });
  return { sleep, calls };
}

function baseOptions(overrides: Partial<RetryOptions> = {}): RetryOptions {
  return {
    maxAttempts: 5,
    baseDelayMs: 100,
    maxDelayMs: 10_000,
    ...overrides,
  };
}

describe('retry: success and attempt numbering', () => {
  it('returns the value of the first successful attempt', async () => {
    const { sleep } = recordingSleep();
    const fn = vi.fn(async (_attempt: number) => 'ok');

    await expect(retry(fn, baseOptions({ sleep }))).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('does not sleep when the first attempt succeeds', async () => {
    const { sleep } = recordingSleep();

    await retry(async () => 1, baseOptions({ sleep }));

    expect(sleep).not.toHaveBeenCalled();
  });

  it('passes the attempt number to fn, starting at 1', async () => {
    const { sleep } = recordingSleep();
    const seen: number[] = [];

    await retry(
      async (attempt) => {
        seen.push(attempt);
        if (attempt < 3) throw new Error('boom');
        return 'done';
      },
      baseOptions({ sleep }),
    );

    expect(seen).toEqual([1, 2, 3]);
  });

  it('accepts a synchronous fn and returns its value', async () => {
    const { sleep } = recordingSleep();

    await expect(retry(() => 42, baseOptions({ sleep }))).resolves.toBe(42);
  });

  it('retries a synchronous fn that throws', async () => {
    const { sleep } = recordingSleep();
    let calls = 0;

    const result = await retry(
      () => {
        calls += 1;
        if (calls < 2) throw new Error('sync boom');
        return 'recovered';
      },
      baseOptions({ sleep }),
    );

    expect(result).toBe('recovered');
    expect(calls).toBe(2);
  });
});

describe('retry: exponential backoff', () => {
  it('waits baseDelayMs after the first failure', async () => {
    const { sleep, calls } = recordingSleep();

    await retry(
      async (attempt) => {
        if (attempt === 1) throw new Error('fail');
        return 'ok';
      },
      baseOptions({ sleep, baseDelayMs: 100 }),
    );

    expect(calls).toEqual([100]);
  });

  it('multiplies the delay by the default factor of 2 after each failure', async () => {
    const { sleep, calls } = recordingSleep();

    await retry(
      async (attempt) => {
        if (attempt < 4) throw new Error('fail');
        return 'ok';
      },
      baseOptions({ sleep, baseDelayMs: 100, maxAttempts: 4 }),
    );

    expect(calls).toEqual([100, 200, 400]);
  });

  it('multiplies the delay by a custom factor', async () => {
    const { sleep, calls } = recordingSleep();

    await retry(
      async (attempt) => {
        if (attempt < 4) throw new Error('fail');
        return 'ok';
      },
      baseOptions({ sleep, baseDelayMs: 10, factor: 3, maxAttempts: 4 }),
    );

    expect(calls).toEqual([10, 30, 90]);
  });

  it('never waits more than maxDelayMs', async () => {
    const { sleep, calls } = recordingSleep();

    await retry(
      async (attempt) => {
        if (attempt < 5) throw new Error('fail');
        return 'ok';
      },
      baseOptions({ sleep, baseDelayMs: 100, factor: 2, maxDelayMs: 300, maxAttempts: 5 }),
    );

    // 100, 200, then 400 capped to 300, then 800 capped to 300.
    expect(calls).toEqual([100, 200, 300, 300]);
  });

  it('does not sleep after the final failed attempt', async () => {
    const { sleep, calls } = recordingSleep();

    await expect(
      retry(
        async () => {
          throw new Error('always');
        },
        baseOptions({ sleep, maxAttempts: 3, baseDelayMs: 50 }),
      ),
    ).rejects.toThrow('always');

    // 3 attempts means only 2 waits between them.
    expect(calls).toEqual([50, 100]);
  });
});

describe('retry: giving up', () => {
  it('stops after maxAttempts total attempts, including the first', async () => {
    const { sleep } = recordingSleep();
    const fn = vi.fn(async (_attempt: number): Promise<string> => {
      throw new Error('nope');
    });

    await expect(retry(fn, baseOptions({ sleep, maxAttempts: 4 }))).rejects.toThrow('nope');
    expect(fn).toHaveBeenCalledTimes(4);
  });

  it('rejects with the last error thrown, not the first', async () => {
    const { sleep } = recordingSleep();
    const errors = [new Error('first'), new Error('second'), new Error('third')];
    let i = 0;

    const promise = retry(
      async () => {
        const err = errors[i];
        i += 1;
        throw err;
      },
      baseOptions({ sleep, maxAttempts: 3 }),
    );

    await expect(promise).rejects.toBe(errors[2]);
  });

  it('with maxAttempts 1 calls fn once and does not retry', async () => {
    const { sleep } = recordingSleep();
    const fn = vi.fn(async (): Promise<never> => {
      throw new Error('once');
    });

    await expect(retry(fn, baseOptions({ sleep, maxAttempts: 1 }))).rejects.toThrow('once');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });
});

describe('retry: shouldRetry', () => {
  it('stops immediately and rejects with the error when shouldRetry returns false', async () => {
    const { sleep } = recordingSleep();
    const fatal = new Error('fatal');
    const fn = vi.fn(async (): Promise<never> => {
      throw fatal;
    });

    await expect(
      retry(fn, baseOptions({ sleep, shouldRetry: () => false })),
    ).rejects.toBe(fatal);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('passes the error and the attempt number to shouldRetry', async () => {
    const { sleep } = recordingSleep();
    const err = new Error('transient');
    const shouldRetry = vi.fn((_error: unknown, _attempt: number) => true);

    await retry(
      async (attempt) => {
        if (attempt === 1) throw err;
        return 'ok';
      },
      baseOptions({ sleep, shouldRetry }),
    );

    expect(shouldRetry).toHaveBeenCalledTimes(1);
    expect(shouldRetry).toHaveBeenCalledWith(err, 1);
  });

  it('retries as long as shouldRetry returns true, then gives up at maxAttempts', async () => {
    const { sleep } = recordingSleep();
    const fn = vi.fn(async (): Promise<never> => {
      throw new Error('again');
    });

    await expect(
      retry(fn, baseOptions({ sleep, maxAttempts: 3, shouldRetry: () => true })),
    ).rejects.toThrow('again');
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it('stops retrying on a later attempt when shouldRetry starts returning false', async () => {
    const { sleep } = recordingSleep();
    const fn = vi.fn(async (attempt: number): Promise<never> => {
      throw new Error(`attempt ${attempt}`);
    });

    await expect(
      retry(fn, baseOptions({ sleep, maxAttempts: 10, shouldRetry: (_e, attempt) => attempt < 2 })),
    ).rejects.toThrow('attempt 2');
    expect(fn).toHaveBeenCalledTimes(2);
  });
});

describe('retry: sleep option', () => {
  it('uses the injected sleep function instead of real timers', async () => {
    const sleep = vi.fn(async (_ms: number) => {});

    await retry(
      async (attempt) => {
        if (attempt === 1) throw new Error('x');
        return 'ok';
      },
      baseOptions({ sleep }),
    );

    expect(sleep).toHaveBeenCalledTimes(1);
  });

  it('uses setTimeout by default', async () => {
    vi.useFakeTimers();
    try {
      let done = false;
      const promise = retry(
        async (attempt) => {
          if (attempt === 1) throw new Error('x');
          return 'ok';
        },
        { maxAttempts: 2, baseDelayMs: 1000, maxDelayMs: 5000 },
      ).then((v) => {
        done = true;
        return v;
      });

      await vi.advanceTimersByTimeAsync(999);
      expect(done).toBe(false);

      await vi.advanceTimersByTimeAsync(1);
      await expect(promise).resolves.toBe('ok');
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('retry: option validation', () => {
  const badOptions: Array<[string, Partial<RetryOptions>]> = [
    ['maxAttempts is 0', { maxAttempts: 0 }],
    ['maxAttempts is negative', { maxAttempts: -1 }],
    ['maxAttempts is not an integer', { maxAttempts: 1.5 }],
    ['maxAttempts is NaN', { maxAttempts: Number.NaN }],
    ['baseDelayMs is negative', { baseDelayMs: -1 }],
    ['baseDelayMs is NaN', { baseDelayMs: Number.NaN }],
    ['maxDelayMs is negative', { maxDelayMs: -1 }],
    ['maxDelayMs is Infinity', { maxDelayMs: Number.POSITIVE_INFINITY }],
    ['factor is less than 1', { factor: 0.5 }],
    ['factor is NaN', { factor: Number.NaN }],
  ];

  for (const [label, overrides] of badOptions) {
    it(`throws RangeError before doing any work when ${label}`, async () => {
      const { sleep } = recordingSleep();
      const fn = vi.fn(async () => 'ok');

      await expect(retry(fn, baseOptions({ sleep, ...overrides }))).rejects.toBeInstanceOf(RangeError);
      expect(fn).not.toHaveBeenCalled();
      expect(sleep).not.toHaveBeenCalled();
    });
  }

  it('accepts maxAttempts of 1 and a zero base delay', async () => {
    const { sleep } = recordingSleep();

    await expect(
      retry(async () => 'ok', baseOptions({ sleep, maxAttempts: 1, baseDelayMs: 0 })),
    ).resolves.toBe('ok');
  });
});
