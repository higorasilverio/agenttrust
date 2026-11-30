import { describe, it, expect, vi, afterEach } from 'vitest';
import { retry } from '../src/index';

afterEach(() => {
  vi.useRealTimers();
});

const noSleep = (_ms: number): Promise<void> => Promise.resolve();

describe('rule 1: attempts and resolution', () => {
  it('calls fn with attempt 1 first and resolves with the first success', async () => {
    const fn = vi.fn(async (attempt: number) => `ok-${attempt}`);
    await expect(retry(fn, { maxAttempts: 3, baseDelayMs: 10, maxDelayMs: 100, sleep: noSleep })).resolves.toBe('ok-1');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenCalledWith(1);
  });

  it('retries with increasing attempt numbers and resolves with the first success', async () => {
    const fn = vi.fn(async (attempt: number) => {
      if (attempt < 3) throw new Error('boom');
      return `ok-${attempt}`;
    });
    await expect(retry(fn, { maxAttempts: 5, baseDelayMs: 10, maxDelayMs: 100, sleep: noSleep })).resolves.toBe('ok-3');
    expect(fn.mock.calls.map((c) => c[0])).toEqual([1, 2, 3]);
  });

  it('accepts a synchronous return value', async () => {
    await expect(retry(() => 42, { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0 })).resolves.toBe(42);
  });
});

describe('rule 2: what counts as a failure', () => {
  it('treats a rejected promise as a failed attempt', async () => {
    const fn = vi.fn(async (attempt: number) => {
      if (attempt === 1) return Promise.reject(new Error('rejected'));
      return 'done';
    });
    await expect(retry(fn, { maxAttempts: 2, baseDelayMs: 0, maxDelayMs: 0, sleep: noSleep })).resolves.toBe('done');
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('treats a synchronous throw as a failed attempt', async () => {
    const fn = vi.fn((attempt: number) => {
      if (attempt === 1) throw new Error('sync');
      return 'done';
    });
    await expect(retry(fn, { maxAttempts: 2, baseDelayMs: 0, maxDelayMs: 0, sleep: noSleep })).resolves.toBe('done');
    expect(fn).toHaveBeenCalledTimes(2);
  });
});

describe('rule 3: when to retry', () => {
  it('stops after maxAttempts attempts, counting the first one', async () => {
    const fn = vi.fn(async () => {
      throw new Error('always');
    });
    await expect(retry(fn, { maxAttempts: 3, baseDelayMs: 0, maxDelayMs: 0, sleep: noSleep })).rejects.toThrow('always');
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it('does not retry when shouldRetry returns false', async () => {
    const fn = vi.fn(async () => {
      throw new Error('fatal');
    });
    await expect(
      retry(fn, { maxAttempts: 5, baseDelayMs: 0, maxDelayMs: 0, sleep: noSleep, shouldRetry: () => false }),
    ).rejects.toThrow('fatal');
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('passes the error and the failed attempt number to shouldRetry', async () => {
    const err1 = new Error('e1');
    const err2 = new Error('e2');
    const fn = vi.fn(async (attempt: number) => {
      throw attempt === 1 ? err1 : err2;
    });
    const shouldRetry = vi.fn(() => true);
    await expect(
      retry(fn, { maxAttempts: 2, baseDelayMs: 0, maxDelayMs: 0, sleep: noSleep, shouldRetry }),
    ).rejects.toBe(err2);
    expect(shouldRetry).toHaveBeenCalledTimes(1);
    expect(shouldRetry).toHaveBeenCalledWith(err1, 1);
  });

  it('retries on every error by default', async () => {
    const fn = vi.fn(async () => {
      throw new Error('x');
    });
    await expect(retry(fn, { maxAttempts: 4, baseDelayMs: 0, maxDelayMs: 0, sleep: noSleep })).rejects.toThrow('x');
    expect(fn).toHaveBeenCalledTimes(4);
  });
});

describe('rule 4: exponential delay', () => {
  it('waits base * factor^(n-1), capped at maxDelayMs, using default factor 2', async () => {
    const sleep = vi.fn(noSleep);
    const fn = vi.fn(async () => {
      throw new Error('x');
    });
    await expect(
      retry(fn, { maxAttempts: 6, baseDelayMs: 100, maxDelayMs: 500, sleep }),
    ).rejects.toThrow('x');
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 200, 400, 500, 500]);
  });

  it('uses a custom factor', async () => {
    const sleep = vi.fn(noSleep);
    const fn = vi.fn(async () => {
      throw new Error('x');
    });
    await expect(
      retry(fn, { maxAttempts: 4, baseDelayMs: 10, maxDelayMs: 10000, factor: 3, sleep }),
    ).rejects.toThrow('x');
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([10, 30, 90]);
  });
});

describe('rule 5: how to wait', () => {
  it('uses options.sleep when given', async () => {
    const sleep = vi.fn(noSleep);
    const fn = vi.fn(async (attempt: number) => {
      if (attempt === 1) throw new Error('x');
      return 'ok';
    });
    await retry(fn, { maxAttempts: 2, baseDelayMs: 50, maxDelayMs: 50, sleep });
    expect(sleep).toHaveBeenCalledTimes(1);
    expect(sleep).toHaveBeenCalledWith(50);
  });

  it('falls back to setTimeout when sleep is not given', async () => {
    vi.useFakeTimers();
    const fn = vi.fn(async (attempt: number) => {
      if (attempt === 1) throw new Error('x');
      return 'ok';
    });
    const promise = retry(fn, { maxAttempts: 2, baseDelayMs: 100, maxDelayMs: 100 });
    await vi.advanceTimersByTimeAsync(99);
    expect(fn).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    await expect(promise).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledTimes(2);
  });
});

describe('rule 6: final rejection', () => {
  it('rejects with the error of the last attempt', async () => {
    let n = 0;
    const fn = vi.fn(async () => {
      n += 1;
      throw new Error(`err-${n}`);
    });
    await expect(retry(fn, { maxAttempts: 3, baseDelayMs: 0, maxDelayMs: 0, sleep: noSleep })).rejects.toThrow('err-3');
  });

  it('does not wait after the last attempt', async () => {
    const sleep = vi.fn(noSleep);
    const fn = vi.fn(async () => {
      throw new Error('x');
    });
    await expect(retry(fn, { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: 1, sleep })).rejects.toThrow('x');
    expect(sleep).toHaveBeenCalledTimes(1);
  });
});

describe('rule 7: option validation', () => {
  const fn = vi.fn(async () => 'ok');
  const base = { maxAttempts: 3, baseDelayMs: 10, maxDelayMs: 100, sleep: noSleep };

  const invalid: Array<[string, Record<string, unknown>]> = [
    ['maxAttempts is 0', { maxAttempts: 0 }],
    ['maxAttempts is negative', { maxAttempts: -1 }],
    ['maxAttempts is not an integer', { maxAttempts: 1.5 }],
    ['maxAttempts is NaN', { maxAttempts: NaN }],
    ['baseDelayMs is negative', { baseDelayMs: -1 }],
    ['baseDelayMs is Infinity', { baseDelayMs: Infinity }],
    ['maxDelayMs is negative', { maxDelayMs: -5 }],
    ['maxDelayMs is NaN', { maxDelayMs: NaN }],
    ['factor is less than 1', { factor: 0.5 }],
    ['factor is Infinity', { factor: Infinity }],
  ];

  for (const [label, override] of invalid) {
    it(`rejects with RangeError and never calls fn when ${label}`, async () => {
      fn.mockClear();
      const promise = retry(fn, { ...base, ...override } as never);
      await expect(promise).rejects.toBeInstanceOf(RangeError);
      expect(fn).not.toHaveBeenCalled();
    });
  }

  it('accepts maxAttempts 1 and factor exactly 1', async () => {
    await expect(retry(fn, { ...base, maxAttempts: 1 })).resolves.toBe('ok');
    await expect(retry(fn, { ...base, factor: 1 })).resolves.toBe('ok');
  });
});
