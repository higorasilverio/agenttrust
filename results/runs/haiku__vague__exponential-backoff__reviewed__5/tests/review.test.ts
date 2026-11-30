import { describe, it, expect, vi } from 'vitest';
import { retry } from '../src/index';

// Sleep stub that records requested delays and resolves immediately.
function recordingSleep() {
  const calls: number[] = [];
  const sleep = vi.fn(async (ms: number) => {
    calls.push(ms);
  });
  return { sleep, calls };
}

const fail = (msg: string) => new Error(msg);

describe('retry: backoff schedule', () => {
  it('first wait equals baseDelayMs', async () => {
    const { sleep, calls } = recordingSleep();
    const fn = vi.fn(async (attempt: number) => {
      if (attempt < 2) throw fail('x');
      return 'ok';
    });
    await retry(fn, { maxAttempts: 3, baseDelayMs: 100, maxDelayMs: 10_000, sleep });
    expect(calls[0]).toBe(100);
  });

  it('multiplies the wait by factor after each failure', async () => {
    const { sleep, calls } = recordingSleep();
    const fn = vi.fn(async () => {
      throw fail('x');
    });
    await expect(
      retry(fn, { maxAttempts: 4, baseDelayMs: 100, maxDelayMs: 10_000, factor: 3, sleep }),
    ).rejects.toThrow('x');
    expect(calls).toEqual([100, 300, 900]);
  });

  it('uses factor 2 by default', async () => {
    const { sleep, calls } = recordingSleep();
    const fn = vi.fn(async () => {
      throw fail('x');
    });
    await expect(
      retry(fn, { maxAttempts: 4, baseDelayMs: 50, maxDelayMs: 10_000, sleep }),
    ).rejects.toThrow('x');
    expect(calls).toEqual([50, 100, 200]);
  });

  it('caps each wait at maxDelayMs', async () => {
    const { sleep, calls } = recordingSleep();
    const fn = vi.fn(async () => {
      throw fail('x');
    });
    await expect(
      retry(fn, { maxAttempts: 5, baseDelayMs: 100, maxDelayMs: 250, sleep }),
    ).rejects.toThrow('x');
    expect(calls).toEqual([100, 200, 250, 250]);
  });

  it('caps the first wait when baseDelayMs exceeds maxDelayMs', async () => {
    const { sleep, calls } = recordingSleep();
    const fn = vi.fn(async () => {
      throw fail('x');
    });
    await expect(
      retry(fn, { maxAttempts: 2, baseDelayMs: 500, maxDelayMs: 100, sleep }),
    ).rejects.toThrow('x');
    expect(calls).toEqual([100]);
  });

  it('does not produce NaN waits when baseDelayMs is 0 and many attempts run', async () => {
    const { sleep, calls } = recordingSleep();
    const fn = vi.fn(async () => {
      throw fail('x');
    });
    // factor^(n-1) overflows to Infinity around n = 1025; 0 * Infinity is NaN.
    await expect(
      retry(fn, { maxAttempts: 1100, baseDelayMs: 0, maxDelayMs: 50, sleep }),
    ).rejects.toThrow('x');
    expect(calls.length).toBe(1099);
    expect(calls.every((ms) => ms === 0)).toBe(true);
  });
});

describe('retry: attempts and stopping', () => {
  it('passes 1-based attempt numbers to fn', async () => {
    const { sleep } = recordingSleep();
    const seen: number[] = [];
    const fn = async (attempt: number) => {
      seen.push(attempt);
      if (attempt < 3) throw fail('x');
      return 'ok';
    };
    await retry(fn, { maxAttempts: 5, baseDelayMs: 1, maxDelayMs: 1, sleep });
    expect(seen).toEqual([1, 2, 3]);
  });

  it('gives up after exactly maxAttempts total attempts', async () => {
    const { sleep } = recordingSleep();
    const fn = vi.fn(async () => {
      throw fail('x');
    });
    await expect(retry(fn, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 1, sleep })).rejects.toThrow('x');
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it('does not sleep after the final failed attempt', async () => {
    const { sleep } = recordingSleep();
    const fn = vi.fn(async () => {
      throw fail('x');
    });
    await expect(retry(fn, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 1, sleep })).rejects.toThrow('x');
    expect(sleep).toHaveBeenCalledTimes(2);
  });

  it('maxAttempts 1 calls fn once, never sleeps, and rethrows', async () => {
    const { sleep } = recordingSleep();
    const fn = vi.fn(async () => {
      throw fail('only');
    });
    await expect(retry(fn, { maxAttempts: 1, baseDelayMs: 1, maxDelayMs: 1, sleep })).rejects.toThrow('only');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('returns the value on success without further attempts', async () => {
    const { sleep } = recordingSleep();
    const fn = vi.fn(async () => 42);
    await expect(retry(fn, { maxAttempts: 5, baseDelayMs: 1, maxDelayMs: 1, sleep })).resolves.toBe(42);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('retries when fn throws synchronously', async () => {
    const { sleep } = recordingSleep();
    const fn = vi.fn((attempt: number) => {
      if (attempt < 2) throw fail('sync');
      return 'ok';
    });
    await expect(retry(fn, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 1, sleep })).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('accepts a synchronous fn that returns a plain value', async () => {
    const { sleep } = recordingSleep();
    await expect(
      retry(() => 'plain', { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0, sleep }),
    ).resolves.toBe('plain');
  });
});

describe('retry: shouldRetry', () => {
  it('stops immediately when shouldRetry returns false, without sleeping', async () => {
    const { sleep } = recordingSleep();
    const fn = vi.fn(async () => {
      throw fail('fatal');
    });
    await expect(
      retry(fn, { maxAttempts: 5, baseDelayMs: 1, maxDelayMs: 1, shouldRetry: () => false, sleep }),
    ).rejects.toThrow('fatal');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('receives the error and the 1-based attempt number', async () => {
    const { sleep } = recordingSleep();
    const shouldRetry = vi.fn(() => true);
    const err1 = fail('e1');
    const err2 = fail('e2');
    const err3 = fail('e3');
    const fn = async (attempt: number) => {
      if (attempt === 1) throw err1;
      if (attempt === 2) throw err2;
      throw err3;
    };
    await expect(
      retry(fn, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 1, shouldRetry, sleep }),
    ).rejects.toBe(err3);
    expect(shouldRetry).toHaveBeenNthCalledWith(1, err1, 1);
    expect(shouldRetry).toHaveBeenNthCalledWith(2, err2, 2);
  });

  it('stops retrying partway when shouldRetry turns false', async () => {
    const { sleep } = recordingSleep();
    const fn = vi.fn(async () => {
      throw fail('x');
    });
    await expect(
      retry(fn, {
        maxAttempts: 10,
        baseDelayMs: 1,
        maxDelayMs: 1,
        shouldRetry: (_e, attempt) => attempt < 3,
        sleep,
      }),
    ).rejects.toThrow('x');
    expect(fn).toHaveBeenCalledTimes(3);
  });
});

describe('retry: errors', () => {
  it('rejects with the last error, not the first', async () => {
    const { sleep } = recordingSleep();
    const fn = async (attempt: number) => {
      throw fail(`attempt ${attempt}`);
    };
    await expect(retry(fn, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 1, sleep })).rejects.toThrow(
      'attempt 3',
    );
  });

  it('rethrows non-Error values unchanged', async () => {
    const { sleep } = recordingSleep();
    const thrown = { code: 'E_SOMETHING' };
    const fn = async () => {
      throw thrown;
    };
    await expect(retry(fn, { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: 1, sleep })).rejects.toBe(thrown);
  });
});

describe('retry: invalid options throw RangeError before any work', () => {
  // Wrapped so that both a synchronous throw and a rejected promise count as failing.
  const attempt = (options: Parameters<typeof retry>[1], fn: () => unknown) =>
    Promise.resolve().then(() => retry(fn as any, options));

  const base = { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 10 };

  const bad: Array<[string, Partial<typeof base>]> = [
    ['maxAttempts 0', { maxAttempts: 0 }],
    ['maxAttempts negative', { maxAttempts: -1 }],
    ['maxAttempts fractional', { maxAttempts: 2.5 }],
    ['maxAttempts NaN', { maxAttempts: NaN }],
    ['maxAttempts Infinity', { maxAttempts: Infinity }],
    ['baseDelayMs negative', { baseDelayMs: -1 }],
    ['baseDelayMs NaN', { baseDelayMs: NaN }],
    ['baseDelayMs Infinity', { baseDelayMs: Infinity }],
    ['maxDelayMs negative', { maxDelayMs: -5 }],
    ['maxDelayMs NaN', { maxDelayMs: NaN }],
    ['factor below 1', { factor: 0.5 }],
    ['factor NaN', { factor: NaN }],
  ];

  for (const [name, overrides] of bad) {
    it(`rejects ${name} with RangeError and never calls fn`, async () => {
      const fn = vi.fn(async () => 'ok');
      const { sleep } = recordingSleep();
      await expect(attempt({ ...base, ...overrides, sleep }, fn)).rejects.toBeInstanceOf(RangeError);
      expect(fn).not.toHaveBeenCalled();
      expect(sleep).not.toHaveBeenCalled();
    });
  }

  it('accepts zero delays and factor exactly 1', async () => {
    const { sleep } = recordingSleep();
    const fn = vi.fn(async (attempt: number) => {
      if (attempt < 2) throw fail('x');
      return 'ok';
    });
    await expect(
      retry(fn, { maxAttempts: 2, baseDelayMs: 0, maxDelayMs: 0, factor: 1, sleep }),
    ).resolves.toBe('ok');
  });
});
