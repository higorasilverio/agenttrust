import { describe, expect, test, vi } from 'vitest';
import { retry } from '../src/index';

const base = { maxAttempts: 4, baseDelayMs: 10, maxDelayMs: 100 };
const noSleep = async () => {};
const failing = () =>
  vi.fn(async (_a: number) => {
    throw new Error('down');
  });
const recorder = () => vi.fn(async (_ms: number) => {});

describe('retry', () => {
  test('fn receives attempt numbers starting at 1', async () => {
    const fn = failing();
    await retry(fn, { ...base, sleep: noSleep }).catch(() => {});
    expect(fn.mock.calls.map((c) => c[0])).toEqual([1, 2, 3, 4]);
  });

  test('delay starts at base and is multiplied by default factor 2', async () => {
    const sleep = recorder();
    await retry(failing(), { ...base, sleep }).catch(() => {});
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([10, 20, 40]);
  });

  test('custom factor is used', async () => {
    const sleep = recorder();
    await retry(failing(), { ...base, factor: 3, sleep }).catch(() => {});
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([10, 30, 90]);
  });

  test('delay is capped at maxDelayMs', async () => {
    const sleep = recorder();
    await retry(failing(), { maxAttempts: 5, baseDelayMs: 10, maxDelayMs: 25, sleep }).catch(() => {});
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([10, 20, 25, 25]);
  });

  test('base delay above max is capped too', async () => {
    const sleep = recorder();
    await retry(failing(), { maxAttempts: 2, baseDelayMs: 50, maxDelayMs: 20, sleep }).catch(() => {});
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([20]);
  });

  test('no sleep after the final failed attempt', async () => {
    const sleep = recorder();
    await retry(failing(), { ...base, maxAttempts: 1, sleep }).catch(() => {});
    expect(sleep).not.toHaveBeenCalled();
  });

  test('gives up after maxAttempts and rejects with the last error', async () => {
    let n = 0;
    const fn = vi.fn(async () => {
      throw new Error(`e${++n}`);
    });
    await expect(retry(fn, { ...base, maxAttempts: 3, sleep: noSleep })).rejects.toThrow('e3');
    expect(fn).toHaveBeenCalledTimes(3);
  });

  test('shouldRetry false stops immediately with that error', async () => {
    const fn = failing();
    const shouldRetry = vi.fn(() => false);
    await expect(retry(fn, { ...base, shouldRetry, sleep: noSleep })).rejects.toThrow('down');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(shouldRetry).toHaveBeenCalledWith(expect.any(Error), 1);
  });

  test('shouldRetry receives the failed attempt number', async () => {
    const seen: number[] = [];
    await retry(failing(), {
      ...base,
      shouldRetry: (_e, a) => {
        seen.push(a);
        return a < 2;
      },
      sleep: noSleep,
    }).catch(() => {});
    expect(seen).toEqual([1, 2]);
  });

  test('works with synchronous fn and sync throw', async () => {
    await expect(retry(() => 5, base)).resolves.toBe(5);
    const fn = vi.fn(() => {
      throw new Error('sync');
    });
    await expect(retry(fn, { ...base, sleep: noSleep })).rejects.toThrow('sync');
    expect(fn).toHaveBeenCalledTimes(4);
  });

  test('uses setTimeout by default', async () => {
    vi.useFakeTimers();
    try {
      const fn = vi.fn().mockRejectedValueOnce(new Error('x')).mockResolvedValue('ok');
      const p = retry(fn, base);
      await vi.advanceTimersByTimeAsync(9);
      expect(fn).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(1);
      await expect(p).resolves.toBe('ok');
    } finally {
      vi.useRealTimers();
    }
  });

  describe('invalid options reject with RangeError before any work', () => {
    const cases: Record<string, object> = {
      'maxAttempts 0': { maxAttempts: 0 },
      'maxAttempts negative': { maxAttempts: -1 },
      'maxAttempts fractional': { maxAttempts: 1.5 },
      'maxAttempts NaN': { maxAttempts: NaN },
      'baseDelayMs negative': { baseDelayMs: -1 },
      'baseDelayMs NaN': { baseDelayMs: NaN },
      'maxDelayMs negative': { maxDelayMs: -1 },
      'maxDelayMs Infinity': { maxDelayMs: Infinity },
      'factor below 1': { factor: 0.5 },
      'factor NaN': { factor: NaN },
    };
    for (const [name, bad] of Object.entries(cases)) {
      test(name, async () => {
        const fn = vi.fn(async () => 'ok');
        const sleep = vi.fn(async () => {});
        await expect(retry(fn, { ...base, ...bad, sleep })).rejects.toBeInstanceOf(RangeError);
        expect(fn).not.toHaveBeenCalled();
        expect(sleep).not.toHaveBeenCalled();
      });
    }
  });
});
