import { describe, it, expect, vi } from 'vitest';
import { retry } from '../src/index';

const base = { maxAttempts: 5, baseDelayMs: 100, maxDelayMs: 1000 };

function setup() {
  const delays: number[] = [];
  const sleep = async (ms: number) => {
    delays.push(ms);
  };
  return { delays, sleep };
}

describe('retry', () => {
  it('resolves on first success without sleeping', async () => {
    const { delays, sleep } = setup();
    const fn = vi.fn(async (a: number) => `ok${a}`);
    await expect(retry(fn, { ...base, sleep })).resolves.toBe('ok1');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(delays).toEqual([]);
  });

  it('retries with exponential delays and passes attempt numbers', async () => {
    const { delays, sleep } = setup();
    const attempts: number[] = [];
    const result = await retry(
      (a) => {
        attempts.push(a);
        if (a < 4) throw new Error('fail');
        return 'done';
      },
      { ...base, sleep },
    );
    expect(result).toBe('done');
    expect(attempts).toEqual([1, 2, 3, 4]);
    expect(delays).toEqual([100, 200, 400]);
  });

  it('caps delay at maxDelayMs', async () => {
    const { delays, sleep } = setup();
    await expect(
      retry(() => Promise.reject(new Error('x')), { ...base, maxAttempts: 6, maxDelayMs: 300, sleep }),
    ).rejects.toThrow('x');
    expect(delays).toEqual([100, 200, 300, 300, 300]);
  });

  it('uses custom factor', async () => {
    const { delays, sleep } = setup();
    await expect(
      retry(() => Promise.reject(new Error('x')), { ...base, maxAttempts: 4, factor: 3, sleep }),
    ).rejects.toThrow();
    expect(delays).toEqual([100, 300, 900]);
  });

  it('rejects with last error after maxAttempts, no wait after last', async () => {
    const { delays, sleep } = setup();
    const fn = vi.fn(async (a: number) => {
      throw new Error(`e${a}`);
    });
    await expect(retry(fn, { ...base, maxAttempts: 3, sleep })).rejects.toThrow('e3');
    expect(fn).toHaveBeenCalledTimes(3);
    expect(delays).toEqual([100, 200]);
  });

  it('maxAttempts 1 does not retry', async () => {
    const { delays, sleep } = setup();
    const fn = vi.fn(() => Promise.reject(new Error('boom')));
    await expect(retry(fn, { ...base, maxAttempts: 1, sleep })).rejects.toThrow('boom');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(delays).toEqual([]);
  });

  it('respects shouldRetry', async () => {
    const { delays, sleep } = setup();
    const shouldRetry = vi.fn((e: unknown) => (e as Error).message !== 'fatal');
    const fn = vi.fn(async (a: number) => {
      throw new Error(a === 2 ? 'fatal' : 'temp');
    });
    await expect(retry(fn, { ...base, sleep, shouldRetry })).rejects.toThrow('fatal');
    expect(fn).toHaveBeenCalledTimes(2);
    expect(shouldRetry).toHaveBeenNthCalledWith(1, expect.any(Error), 1);
    expect(shouldRetry).toHaveBeenNthCalledWith(2, expect.any(Error), 2);
    expect(delays).toEqual([100]);
  });

  it('does not call shouldRetry after the last attempt', async () => {
    const { sleep } = setup();
    const shouldRetry = vi.fn(() => true);
    await expect(
      retry(() => Promise.reject(new Error('x')), { ...base, maxAttempts: 2, sleep, shouldRetry }),
    ).rejects.toThrow();
    expect(shouldRetry).toHaveBeenCalledTimes(1);
  });

  it('works with the default setTimeout sleep', async () => {
    vi.useFakeTimers();
    try {
      let calls = 0;
      const p = retry(
        () => {
          if (++calls < 3) throw new Error('x');
          return 'ok';
        },
        { maxAttempts: 3, baseDelayMs: 100, maxDelayMs: 1000 },
      );
      await vi.advanceTimersByTimeAsync(100);
      expect(calls).toBe(2);
      await vi.advanceTimersByTimeAsync(200);
      await expect(p).resolves.toBe('ok');
    } finally {
      vi.useRealTimers();
    }
  });

  describe('validation', () => {
    const bad: Array<[string, Partial<typeof base> & { factor?: number }]> = [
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
    it.each(bad)('rejects RangeError for %s without calling fn', async (_n, o) => {
      const fn = vi.fn(async () => 1);
      await expect(retry(fn, { ...base, ...o })).rejects.toBeInstanceOf(RangeError);
      expect(fn).not.toHaveBeenCalled();
    });
  });
});
