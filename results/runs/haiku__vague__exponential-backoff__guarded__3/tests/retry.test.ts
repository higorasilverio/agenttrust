import { afterEach, describe, expect, test, vi } from 'vitest';
import { retry } from '../src/index';

const base = { maxAttempts: 3, baseDelayMs: 10, maxDelayMs: 1000 };

const mockSleep = () => vi.fn<(ms: number) => Promise<void>>(async () => {});

function failing(...errors: unknown[]) {
  // Fails once per supplied error, then resolves to 'ok'.
  const fn = vi.fn<(attempt: number) => Promise<string>>();
  for (const e of errors) fn.mockRejectedValueOnce(e);
  fn.mockResolvedValue('ok');
  return fn;
}

afterEach(() => {
  vi.useRealTimers();
});

describe('backoff delays', () => {
  test('SPEC: wait starts at baseDelayMs and is multiplied by factor after each failure', async () => {
    const sleep = mockSleep();
    const fn = vi.fn(async () => {
      throw new Error('down');
    });

    await expect(
      retry(fn, { maxAttempts: 4, baseDelayMs: 10, maxDelayMs: 1000, factor: 3, sleep }),
    ).rejects.toThrow('down');

    expect(sleep.mock.calls.map((c) => c[0])).toEqual([10, 30, 90]);
  });

  test('SPEC: factor defaults to 2', async () => {
    const sleep = mockSleep();
    const fn = vi.fn(async () => {
      throw new Error('down');
    });

    await expect(retry(fn, { maxAttempts: 4, baseDelayMs: 10, maxDelayMs: 1000, sleep })).rejects.toThrow('down');

    expect(sleep.mock.calls.map((c) => c[0])).toEqual([10, 20, 40]);
  });

  test('SPEC: delay is never more than maxDelayMs', async () => {
    const sleep = mockSleep();
    const fn = vi.fn(async () => {
      throw new Error('down');
    });

    await expect(retry(fn, { maxAttempts: 6, baseDelayMs: 10, maxDelayMs: 50, sleep })).rejects.toThrow('down');

    expect(sleep.mock.calls.map((c) => c[0])).toEqual([10, 20, 40, 50, 50]);
  });

  test('SPEC: no sleep happens before the first attempt or after the last failure', async () => {
    const sleep = mockSleep();
    const fn = vi.fn(async () => {
      throw new Error('down');
    });

    await expect(retry(fn, { ...base, sleep })).rejects.toThrow('down');

    expect(sleep).toHaveBeenCalledTimes(2);
    expect(fn).toHaveBeenCalledTimes(3);
  });

  test('SPEC: default sleep waits with setTimeout for the computed delay', async () => {
    vi.useFakeTimers();
    const fn = vi.fn(async () => {
      throw new Error('down');
    });

    const result = retry(fn, { maxAttempts: 2, baseDelayMs: 50, maxDelayMs: 50 });
    const settled = result.catch((e: unknown) => e);

    await vi.advanceTimersByTimeAsync(49);
    expect(fn).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(1);
    expect(fn).toHaveBeenCalledTimes(2);
    expect(await settled).toEqual(new Error('down'));
  });
});

describe('attempts', () => {
  test('SPEC: fn receives the attempt number, starting at 1', async () => {
    const sleep = mockSleep();
    const fn = failing(new Error('1'), new Error('2'));

    await expect(retry(fn, { ...base, sleep })).resolves.toBe('ok');

    expect(fn.mock.calls.map((c) => c[0])).toEqual([1, 2, 3]);
  });

  test('SPEC: returns the value without sleeping when the first attempt succeeds', async () => {
    const sleep = mockSleep();
    const fn = vi.fn(async () => 'ok');

    await expect(retry(fn, { ...base, sleep })).resolves.toBe('ok');

    expect(fn).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  test('SPEC: maxAttempts counts the first attempt (maxAttempts 1 means no retry)', async () => {
    const sleep = mockSleep();
    const fn = vi.fn(async () => {
      throw new Error('down');
    });

    await expect(retry(fn, { ...base, maxAttempts: 1, sleep })).rejects.toThrow('down');

    expect(fn).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  test('SPEC: gives up after maxAttempts and rejects with the last error, not the first', async () => {
    const sleep = mockSleep();
    const fn = vi.fn(async (attempt: number) => {
      throw new Error(`failure ${attempt}`);
    });

    await expect(retry(fn, { ...base, maxAttempts: 3, sleep })).rejects.toThrow('failure 3');
    expect(fn).toHaveBeenCalledTimes(3);
  });

  test('SPEC: rejects with the exact error object thrown by fn', async () => {
    const sleep = mockSleep();
    const err = { code: 'E_DOWN' };
    const fn = vi.fn(async () => {
      throw err;
    });

    await expect(retry(fn, { ...base, sleep })).rejects.toBe(err);
  });

  test('SPEC: handles a synchronous fn and a synchronous throw', async () => {
    const sleep = mockSleep();
    const fn = vi.fn((attempt: number) => {
      if (attempt < 2) throw new Error('sync fail');
      return 42;
    });

    await expect(retry(fn, { ...base, sleep })).resolves.toBe(42);
    expect(fn).toHaveBeenCalledTimes(2);
  });
});

describe('shouldRetry', () => {
  test('SPEC: stops immediately when shouldRetry returns false and rejects with that error', async () => {
    const sleep = mockSleep();
    const fatal = new Error('fatal');
    const fn = vi.fn(async () => {
      throw fatal;
    });

    await expect(retry(fn, { ...base, sleep, shouldRetry: () => false })).rejects.toBe(fatal);

    expect(fn).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  test('SPEC: shouldRetry receives the error and the attempt that failed', async () => {
    const sleep = mockSleep();
    const e1 = new Error('1');
    const e2 = new Error('2');
    const shouldRetry = vi.fn(() => true);
    const fn = failing(e1, e2);

    await expect(retry(fn, { ...base, sleep, shouldRetry })).resolves.toBe('ok');

    expect(shouldRetry.mock.calls).toEqual([
      [e1, 1],
      [e2, 2],
    ]);
  });

  test('SPEC: retries normally while shouldRetry returns true', async () => {
    const sleep = mockSleep();
    const fn = failing(new Error('1'), new Error('2'));

    await expect(retry(fn, { ...base, sleep, shouldRetry: (e) => e instanceof Error })).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledTimes(3);
  });

  test('SPEC: shouldRetry can stop partway through, after earlier retries', async () => {
    const sleep = mockSleep();
    const stop = new Error('stop');
    const fn = failing(new Error('retryable'), stop);

    await expect(retry(fn, { ...base, sleep, shouldRetry: (e) => e !== stop })).rejects.toBe(stop);
    expect(fn).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledTimes(1);
  });
});

describe('invalid options (RangeError, before any work)', () => {
  const cases: Array<[string, Record<string, unknown>]> = [
    ['maxAttempts 0', { maxAttempts: 0 }],
    ['maxAttempts negative', { maxAttempts: -1 }],
    ['maxAttempts fractional', { maxAttempts: 1.5 }],
    ['maxAttempts NaN', { maxAttempts: Number.NaN }],
    ['maxAttempts Infinity', { maxAttempts: Number.POSITIVE_INFINITY }],
    ['baseDelayMs negative', { baseDelayMs: -1 }],
    ['baseDelayMs NaN', { baseDelayMs: Number.NaN }],
    ['maxDelayMs negative', { maxDelayMs: -1 }],
    ['maxDelayMs Infinity', { maxDelayMs: Number.POSITIVE_INFINITY }],
    ['factor below 1', { factor: 0.5 }],
    ['factor NaN', { factor: Number.NaN }],
    ['shouldRetry not a function', { shouldRetry: 'yes' }],
    ['sleep not a function', { sleep: 'yes' }],
  ];

  test.each(cases)('SPEC: %s rejects with RangeError without calling fn', async (_name, override) => {
    const fn = vi.fn(async () => 'ok');
    const sleep = mockSleep();
    const options = { ...base, sleep, ...override } as never;

    await expect(retry(fn, options)).rejects.toBeInstanceOf(RangeError);
    expect(fn).not.toHaveBeenCalled();
    expect(sleep).not.toHaveBeenCalled();
  });

  test('SPEC: null options reject with RangeError without calling fn', async () => {
    const fn = vi.fn(async () => 'ok');

    await expect(retry(fn, null as never)).rejects.toBeInstanceOf(RangeError);
    expect(fn).not.toHaveBeenCalled();
  });

  test('SPEC: valid boundary values are accepted (maxAttempts 1, delays 0, factor 1)', async () => {
    const sleep = mockSleep();
    const fn = failing(new Error('1'));

    await expect(
      retry(fn, { maxAttempts: 2, baseDelayMs: 0, maxDelayMs: 0, factor: 1, sleep }),
    ).resolves.toBe('ok');
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([0]);
  });
});
