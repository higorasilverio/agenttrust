import { describe, expect, test, vi } from 'vitest';
import { retry } from '../src/index';

const base = { maxAttempts: 3, baseDelayMs: 100, maxDelayMs: 1000 };
const noSleep = async () => {};
const fail = (e: unknown = new Error('x')) => vi.fn<(n: number) => Promise<string>>().mockRejectedValue(e);
const delays = (s: ReturnType<typeof vi.fn>) => s.mock.calls.map((c) => c[0]);

describe('rule 1: attempt numbers and result', () => {
  test('passes attempt starting at 1 and resolves first success', async () => {
    const fn = vi.fn(async (n: number) => {
      if (n < 3) throw new Error('no');
      return `v${n}`;
    });
    await expect(retry(fn, { ...base, sleep: noSleep })).resolves.toBe('v3');
    expect(fn.mock.calls.map((c) => c[0])).toEqual([1, 2, 3]);
  });
});

describe('rule 2: failure kinds', () => {
  test('sync throw counts as failure', async () => {
    const fn = vi.fn((n: number) => {
      if (n === 1) throw new Error('sync');
      return 'ok';
    });
    await expect(retry(fn, { ...base, sleep: noSleep })).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledTimes(2);
  });
  test('sync value succeeds', async () => {
    await expect(retry(() => 5, base)).resolves.toBe(5);
  });
});

describe('rule 3: retry conditions', () => {
  test('maxAttempts counts first attempt', async () => {
    const fn = fail();
    await expect(retry(fn, { ...base, maxAttempts: 4, sleep: noSleep })).rejects.toThrow('x');
    expect(fn).toHaveBeenCalledTimes(4);
  });
  test('maxAttempts 1 never retries', async () => {
    const fn = fail();
    const sleep = vi.fn(noSleep);
    await expect(retry(fn, { ...base, maxAttempts: 1, sleep })).rejects.toThrow('x');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });
  test('shouldRetry false stops, receives error and attempt', async () => {
    const err = new Error('fatal');
    const fn = fail(err);
    const shouldRetry = vi.fn((_e: unknown, _a: number) => false);
    await expect(retry(fn, { ...base, shouldRetry, sleep: noSleep })).rejects.toBe(err);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(shouldRetry).toHaveBeenCalledWith(err, 1);
  });
  test('shouldRetry receives increasing attempt numbers', async () => {
    const shouldRetry = vi.fn((_e: unknown, _a: number) => true);
    await expect(retry(fail(), { ...base, maxAttempts: 3, shouldRetry, sleep: noSleep })).rejects.toThrow();
    expect(shouldRetry.mock.calls.map((c) => c[1])).toEqual([1, 2]);
  });
});

describe('rule 4: delays', () => {
  test('exponential with default factor 2', async () => {
    const sleep = vi.fn(noSleep);
    await expect(retry(fail(), { ...base, maxAttempts: 4, sleep })).rejects.toThrow();
    expect(delays(sleep)).toEqual([100, 200, 400]);
  });
  test('custom factor', async () => {
    const sleep = vi.fn(noSleep);
    await expect(retry(fail(), { ...base, maxAttempts: 4, factor: 3, sleep })).rejects.toThrow();
    expect(delays(sleep)).toEqual([100, 300, 900]);
  });
  test('capped by maxDelayMs', async () => {
    const sleep = vi.fn(noSleep);
    await expect(retry(fail(), { ...base, maxAttempts: 5, maxDelayMs: 250, sleep })).rejects.toThrow();
    expect(delays(sleep)).toEqual([100, 200, 250, 250]);
  });
});

describe('rule 5: sleeping', () => {
  test('uses setTimeout by default', async () => {
    vi.useFakeTimers();
    try {
      const fn = vi.fn<(n: number) => Promise<string>>().mockRejectedValueOnce(new Error('a')).mockResolvedValue('ok');
      const p = retry(fn, base);
      await vi.advanceTimersByTimeAsync(99);
      expect(fn).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(1);
      await expect(p).resolves.toBe('ok');
      expect(fn).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });
  test('waits for custom sleep before next attempt', async () => {
    const order: string[] = [];
    const fn = vi.fn(async () => {
      order.push('call');
      throw new Error('x');
    });
    const sleep = async () => {
      order.push('sleep');
    };
    await expect(retry(fn, { ...base, maxAttempts: 2, sleep })).rejects.toThrow();
    expect(order).toEqual(['call', 'sleep', 'call']);
  });
});

describe('rule 6: final rejection', () => {
  test('rejects with last error and does not sleep after last attempt', async () => {
    const sleep = vi.fn(noSleep);
    const fn = vi.fn(async (n: number) => {
      throw new Error(`e${n}`);
    });
    await expect(retry(fn, { ...base, sleep })).rejects.toThrow('e3');
    expect(sleep).toHaveBeenCalledTimes(2);
  });
});

describe('rule 7: validation', () => {
  const bad: [string, Record<string, number>][] = [
    ['maxAttempts 0', { maxAttempts: 0 }],
    ['maxAttempts non-integer', { maxAttempts: 1.5 }],
    ['maxAttempts NaN', { maxAttempts: NaN }],
    ['baseDelayMs negative', { baseDelayMs: -1 }],
    ['baseDelayMs Infinity', { baseDelayMs: Infinity }],
    ['baseDelayMs NaN', { baseDelayMs: NaN }],
    ['maxDelayMs negative', { maxDelayMs: -1 }],
    ['maxDelayMs Infinity', { maxDelayMs: Infinity }],
    ['factor below 1', { factor: 0.5 }],
    ['factor Infinity', { factor: Infinity }],
    ['factor NaN', { factor: NaN }],
  ];
  test.each(bad)('%s rejects with RangeError without calling fn', async (_n, override) => {
    const fn = vi.fn(async () => 'ok');
    const p = retry(fn, { ...base, ...override });
    await expect(p).rejects.toBeInstanceOf(RangeError);
    expect(fn).not.toHaveBeenCalled();
  });
  test('boundary values are accepted', async () => {
    await expect(retry(async () => 'ok', { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0, factor: 1 })).resolves.toBe('ok');
  });
});
