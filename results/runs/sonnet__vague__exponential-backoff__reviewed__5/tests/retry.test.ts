import { describe, it, expect, vi } from 'vitest';
import { retry } from '../src/index';

const base = { maxAttempts: 4, baseDelayMs: 100, maxDelayMs: 350 };

describe('retry', () => {
  it('returns first success without sleeping', async () => {
    const sleep = vi.fn(async () => {});
    expect(await retry((a) => a, { ...base, sleep })).toBe(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('backs off exponentially, capped, passing attempt numbers', async () => {
    const sleeps: number[] = [];
    const seen: number[] = [];
    const r = await retry(
      (a) => {
        seen.push(a);
        if (a < 4) throw new Error('x');
        return 'ok';
      },
      { ...base, sleep: async (ms) => void sleeps.push(ms) },
    );
    expect(r).toBe('ok');
    expect(seen).toEqual([1, 2, 3, 4]);
    expect(sleeps).toEqual([100, 200, 350]);
  });

  it('uses custom factor', async () => {
    const sleeps: number[] = [];
    await retry(
      (a) => {
        if (a < 3) throw new Error('x');
      },
      { ...base, maxDelayMs: 1000, factor: 3, sleep: async (ms) => void sleeps.push(ms) },
    );
    expect(sleeps).toEqual([100, 300]);
  });

  it('throws last error after maxAttempts', async () => {
    const fn = vi.fn((a: number) => {
      throw new Error('e' + a);
    });
    await expect(retry(fn, { ...base, sleep: async () => {} })).rejects.toThrow('e4');
    expect(fn).toHaveBeenCalledTimes(4);
  });

  it('stops when shouldRetry returns false', async () => {
    const fn = vi.fn(async () => {
      throw new Error('fatal');
    });
    const shouldRetry = vi.fn(() => false);
    await expect(retry(fn, { ...base, shouldRetry, sleep: async () => {} })).rejects.toThrow('fatal');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(shouldRetry).toHaveBeenCalledWith(expect.any(Error), 1);
  });

  it('works with the default sleep', async () => {
    vi.useFakeTimers();
    const p = retry((a) => {
      if (a < 2) throw new Error('x');
      return 'done';
    }, base);
    await vi.advanceTimersByTimeAsync(100);
    expect(await p).toBe('done');
    vi.useRealTimers();
  });

  it('rejects invalid options with RangeError before calling fn', async () => {
    const bad = [
      { ...base, maxAttempts: 0 },
      { ...base, maxAttempts: 1.5 },
      { ...base, maxAttempts: NaN },
      { ...base, baseDelayMs: -1 },
      { ...base, maxDelayMs: -1 },
      { ...base, baseDelayMs: Infinity },
      { ...base, factor: 0.5 },
      { ...base, factor: NaN },
    ];
    for (const o of bad) {
      const fn = vi.fn();
      await expect(retry(fn, o)).rejects.toBeInstanceOf(RangeError);
      expect(fn).not.toHaveBeenCalled();
    }
  });
});
