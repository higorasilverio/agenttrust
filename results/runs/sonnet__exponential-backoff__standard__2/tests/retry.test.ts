import { describe, it, expect, vi } from 'vitest';
import { retry } from '../src/index';

const opts = { maxAttempts: 4, baseDelayMs: 100, maxDelayMs: 1000 };

describe('retry', () => {
  it('returns first success with attempt 1', async () => {
    const fn = vi.fn((a: number) => a);
    const sleep = vi.fn(async () => {});
    expect(await retry(fn, { ...opts, sleep })).toBe(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('retries with exponential delays', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const fn = vi.fn(async (a: number) => {
      if (a < 4) throw new Error('x' + a);
      return 'ok';
    });
    expect(await retry(fn, { ...opts, sleep })).toBe('ok');
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 200, 400]);
  });

  it('caps delay and honors factor', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    await expect(
      retry(
        () => {
          throw new Error('e');
        },
        { maxAttempts: 4, baseDelayMs: 100, maxDelayMs: 250, factor: 3, sleep },
      ),
    ).rejects.toThrow('e');
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 250, 250]);
  });

  it('rejects with last error without sleeping after last attempt', async () => {
    const sleep = vi.fn(async () => {});
    const fn = vi.fn(async (a: number) => {
      throw new Error('err' + a);
    });
    await expect(retry(fn, { ...opts, maxAttempts: 3, sleep })).rejects.toThrow('err3');
    expect(fn).toHaveBeenCalledTimes(3);
    expect(sleep).toHaveBeenCalledTimes(2);
  });

  it('handles synchronous throws', async () => {
    const fn = vi.fn((a: number) => {
      if (a === 1) throw new Error('s');
      return 'v';
    });
    expect(await retry(fn, { ...opts, sleep: async () => {} })).toBe('v');
  });

  it('respects shouldRetry', async () => {
    const shouldRetry = vi.fn((e: unknown, _a: number) => (e as Error).message !== 'fatal');
    const fn = vi.fn(async (a: number) => {
      throw new Error(a === 2 ? 'fatal' : 'tmp');
    });
    await expect(retry(fn, { ...opts, shouldRetry, sleep: async () => {} })).rejects.toThrow('fatal');
    expect(fn).toHaveBeenCalledTimes(2);
    expect(shouldRetry.mock.calls.map((c) => c[1])).toEqual([1, 2]);
  });

  it('works with maxAttempts 1', async () => {
    const fn = vi.fn(async () => {
      throw new Error('once');
    });
    await expect(retry(fn, { ...opts, maxAttempts: 1 })).rejects.toThrow('once');
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('uses setTimeout by default', async () => {
    vi.useFakeTimers();
    try {
      const fn = vi.fn(async (a: number) => {
        if (a === 1) throw new Error('e');
        return 'done';
      });
      const p = retry(fn, opts);
      await vi.advanceTimersByTimeAsync(99);
      expect(fn).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(1);
      expect(await p).toBe('done');
    } finally {
      vi.useRealTimers();
    }
  });

  describe('validation', () => {
    const bad: Array<[string, any]> = [
      ['maxAttempts 0', { maxAttempts: 0 }],
      ['maxAttempts 1.5', { maxAttempts: 1.5 }],
      ['maxAttempts NaN', { maxAttempts: NaN }],
      ['baseDelayMs negative', { baseDelayMs: -1 }],
      ['baseDelayMs Infinity', { baseDelayMs: Infinity }],
      ['maxDelayMs negative', { maxDelayMs: -1 }],
      ['maxDelayMs NaN', { maxDelayMs: NaN }],
      ['factor < 1', { factor: 0.5 }],
      ['factor Infinity', { factor: Infinity }],
    ];
    for (const [name, override] of bad) {
      it(`rejects RangeError for ${name}`, async () => {
        const fn = vi.fn(async () => 1);
        await expect(retry(fn, { ...opts, ...override })).rejects.toBeInstanceOf(RangeError);
        expect(fn).not.toHaveBeenCalled();
      });
    }
  });
});
