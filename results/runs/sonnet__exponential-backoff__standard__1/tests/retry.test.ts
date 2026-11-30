import { describe, it, expect, vi } from 'vitest';
import { retry } from '../src/index';

const base = { maxAttempts: 4, baseDelayMs: 100, maxDelayMs: 1000 };

describe('retry', () => {
  it('returns first success', async () => {
    const fn = vi.fn(async (a: number) => a);
    expect(await retry(fn, base)).toBe(1);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('retries with exponential delays', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const fn = vi.fn((a: number) => {
      if (a < 4) throw new Error('x' + a);
      return 'ok';
    });
    expect(await retry(fn, { ...base, sleep })).toBe('ok');
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 200, 400]);
  });

  it('caps delay at maxDelayMs and honors factor', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    await expect(
      retry(async () => { throw new Error('e'); }, { maxAttempts: 4, baseDelayMs: 100, maxDelayMs: 250, factor: 3, sleep }),
    ).rejects.toThrow('e');
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 250, 250]);
  });

  it('rejects with last error without waiting after last attempt', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const fn = vi.fn(async (a: number) => { throw new Error('e' + a); });
    await expect(retry(fn, { ...base, maxAttempts: 3, sleep })).rejects.toThrow('e3');
    expect(fn).toHaveBeenCalledTimes(3);
    expect(sleep).toHaveBeenCalledTimes(2);
  });

  it('respects shouldRetry', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const shouldRetry = vi.fn((_e: unknown, a: number) => a < 2);
    const fn = vi.fn(async (a: number) => { throw new Error('e' + a); });
    await expect(retry(fn, { ...base, sleep, shouldRetry })).rejects.toThrow('e2');
    expect(shouldRetry).toHaveBeenCalledWith(expect.any(Error), 1);
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('uses setTimeout by default', async () => {
    vi.useFakeTimers();
    let n = 0;
    const p = retry(() => {
      if (++n < 2) throw new Error('x');
      return 'done';
    }, base);
    await vi.advanceTimersByTimeAsync(100);
    expect(await p).toBe('done');
    vi.useRealTimers();
  });

  it.each([
    { maxAttempts: 0 },
    { maxAttempts: 1.5 },
    { maxAttempts: NaN },
    { baseDelayMs: -1 },
    { baseDelayMs: Infinity },
    { maxDelayMs: -1 },
    { maxDelayMs: NaN },
    { factor: 0.5 },
    { factor: Infinity },
    { factor: NaN },
  ])('rejects invalid options %o with RangeError', async (bad) => {
    const fn = vi.fn(async () => 1);
    await expect(retry(fn, { ...base, ...bad })).rejects.toBeInstanceOf(RangeError);
    expect(fn).not.toHaveBeenCalled();
  });
});
