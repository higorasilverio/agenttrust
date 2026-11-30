import { describe, it, expect, vi } from 'vitest';
import { retry } from '../src/index';

const base = { maxAttempts: 4, baseDelayMs: 100, maxDelayMs: 300 };

describe('retry', () => {
  it('returns first success', async () => {
    const sleep = vi.fn(async () => {});
    expect(await retry((a) => a, { ...base, sleep })).toBe(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('retries with capped exponential delays', async () => {
    const delays: number[] = [];
    const sleep = async (ms: number) => {
      delays.push(ms);
    };
    const r = await retry(
      (a) => {
        if (a < 4) throw new Error('x');
        return a;
      },
      { ...base, sleep },
    );
    expect(r).toBe(4);
    expect(delays).toEqual([100, 200, 300]);
  });

  it('uses custom factor and rejects with last error without final wait', async () => {
    const delays: number[] = [];
    const sleep = async (ms: number) => {
      delays.push(ms);
    };
    await expect(
      retry(
        async (a) => {
          throw new Error('e' + a);
        },
        { maxAttempts: 3, baseDelayMs: 10, maxDelayMs: 1000, factor: 3, sleep },
      ),
    ).rejects.toThrow('e3');
    expect(delays).toEqual([10, 30]);
  });

  it('respects shouldRetry', async () => {
    const fn = vi.fn(async () => {
      throw new Error('no');
    });
    const shouldRetry = vi.fn(() => false);
    await expect(retry(fn, { ...base, shouldRetry, sleep: async () => {} })).rejects.toThrow('no');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(shouldRetry).toHaveBeenCalledWith(expect.any(Error), 1);
  });

  it('uses setTimeout by default', async () => {
    vi.useFakeTimers();
    const p = retry(
      (a) => {
        if (a < 2) throw new Error('x');
        return 'ok';
      },
      base,
    );
    await vi.advanceTimersByTimeAsync(100);
    expect(await p).toBe('ok');
    vi.useRealTimers();
  });

  it.each([
    { ...base, maxAttempts: 0 },
    { ...base, maxAttempts: 1.5 },
    { ...base, baseDelayMs: -1 },
    { ...base, maxDelayMs: Infinity },
    { ...base, baseDelayMs: NaN },
    { ...base, factor: 0.5 },
    { ...base, factor: Infinity },
  ])('rejects invalid options %#', async (o) => {
    const fn = vi.fn();
    await expect(retry(fn, o)).rejects.toBeInstanceOf(RangeError);
    expect(fn).not.toHaveBeenCalled();
  });
});
