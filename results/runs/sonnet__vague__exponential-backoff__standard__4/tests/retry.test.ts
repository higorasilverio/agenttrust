import { describe, it, expect, vi } from 'vitest';
import { retry } from '../src/index';

const base = { maxAttempts: 4, baseDelayMs: 100, maxDelayMs: 350 };

describe('retry', () => {
  it('returns first success without sleeping', async () => {
    const sleep = vi.fn(async () => {});
    expect(await retry(() => 'ok', { ...base, sleep })).toBe('ok');
    expect(sleep).not.toHaveBeenCalled();
  });

  it('backs off exponentially, capped, passing attempt numbers', async () => {
    const sleeps: number[] = [];
    const seen: number[] = [];
    const r = await retry(
      async (a) => {
        seen.push(a);
        if (a < 4) throw new Error('x');
        return a;
      },
      { ...base, sleep: async (ms) => void sleeps.push(ms) },
    );
    expect(r).toBe(4);
    expect(seen).toEqual([1, 2, 3, 4]);
    expect(sleeps).toEqual([100, 200, 350]);
  });

  it('uses custom factor', async () => {
    const sleeps: number[] = [];
    await retry(
      (a) => {
        if (a < 3) throw new Error('x');
      },
      { ...base, factor: 3, sleep: async (ms) => void sleeps.push(ms) },
    );
    expect(sleeps).toEqual([100, 300]);
  });

  it('gives up after maxAttempts with last error', async () => {
    const fn = vi.fn((a: number) => {
      throw new Error('e' + a);
    });
    await expect(retry(fn, { ...base, maxAttempts: 3, sleep: async () => {} })).rejects.toThrow('e3');
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it('stops when shouldRetry says no', async () => {
    const fn = vi.fn((a: number) => {
      throw new Error('e' + a);
    });
    const shouldRetry = vi.fn((_e: unknown, a: number) => a < 2);
    await expect(retry(fn, { ...base, shouldRetry, sleep: async () => {} })).rejects.toThrow('e2');
    expect(shouldRetry).toHaveBeenCalledWith(expect.any(Error), 1);
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('uses setTimeout by default', async () => {
    vi.useFakeTimers();
    const p = retry(
      (a) => {
        if (a < 2) throw new Error('x');
        return 'done';
      },
      { ...base },
    );
    await vi.advanceTimersByTimeAsync(100);
    expect(await p).toBe('done');
    vi.useRealTimers();
  });

  it.each([
    { maxAttempts: 0 },
    { maxAttempts: 1.5 },
    { maxAttempts: NaN },
    { baseDelayMs: -1 },
    { baseDelayMs: NaN },
    { maxDelayMs: -1 },
    { maxDelayMs: Infinity },
    { factor: 0.5 },
    { factor: NaN },
  ])('rejects invalid options %j with RangeError before calling fn', async (bad) => {
    const fn = vi.fn();
    await expect(retry(fn, { ...base, ...bad })).rejects.toBeInstanceOf(RangeError);
    expect(fn).not.toHaveBeenCalled();
  });
});
