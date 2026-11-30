import { describe, it, expect, vi } from 'vitest';
import { retry } from '../src/index';

const base = { maxAttempts: 5, baseDelayMs: 100, maxDelayMs: 500 };

describe('retry', () => {
  it('returns first success without sleeping', async () => {
    const sleep = vi.fn(async () => {});
    expect(await retry((a) => a, { ...base, sleep })).toBe(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('backs off exponentially, capped, with attempt numbers', async () => {
    const sleeps: number[] = [];
    const seen: number[] = [];
    const r = await retry(
      async (a) => {
        seen.push(a);
        if (a < 5) throw new Error('x');
        return 'ok';
      },
      { ...base, sleep: async (ms) => void sleeps.push(ms) },
    );
    expect(r).toBe('ok');
    expect(seen).toEqual([1, 2, 3, 4, 5]);
    expect(sleeps).toEqual([100, 200, 400, 500]);
  });

  it('uses custom factor', async () => {
    const sleeps: number[] = [];
    await retry(
      (a) => {
        if (a < 3) throw new Error('x');
        return 1;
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
    expect(fn).toHaveBeenCalledTimes(2);
    expect(shouldRetry).toHaveBeenCalledWith(expect.any(Error), 1);
  });

  it('maxAttempts 1 runs once', async () => {
    const fn = vi.fn(() => {
      throw new Error('once');
    });
    await expect(retry(fn, { ...base, maxAttempts: 1 })).rejects.toThrow('once');
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('works with the default sleep', async () => {
    const r = await retry(
      (a) => {
        if (a < 2) throw new Error('x');
        return 'y';
      },
      { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: 1 },
    );
    expect(r).toBe('y');
  });

  it.each([
    [{ maxAttempts: 0 }],
    [{ maxAttempts: 1.5 }],
    [{ maxAttempts: NaN }],
    [{ baseDelayMs: -1 }],
    [{ baseDelayMs: NaN }],
    [{ maxDelayMs: -1 }],
    [{ maxDelayMs: Infinity }],
    [{ factor: 0.5 }],
    [{ factor: NaN }],
  ])('rejects invalid options %j with RangeError before calling fn', async (bad) => {
    const fn = vi.fn();
    await expect(retry(fn, { ...base, ...bad })).rejects.toBeInstanceOf(RangeError);
    expect(fn).not.toHaveBeenCalled();
  });
});
