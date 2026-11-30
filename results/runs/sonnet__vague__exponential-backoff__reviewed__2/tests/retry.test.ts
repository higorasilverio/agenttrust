import { describe, it, expect, vi } from 'vitest';
import { retry } from '../src/index';

const opts = { maxAttempts: 4, baseDelayMs: 100, maxDelayMs: 350 };

describe('retry', () => {
  it('returns on first success without sleeping', async () => {
    const sleep = vi.fn(async () => {});
    expect(await retry(() => 'ok', { ...opts, sleep })).toBe('ok');
    expect(sleep).not.toHaveBeenCalled();
  });

  it('passes attempt numbers and backs off with cap', async () => {
    const sleeps: number[] = [];
    const attempts: number[] = [];
    const sleep = async (ms: number) => {
      sleeps.push(ms);
    };
    const res = await retry(
      async (n) => {
        attempts.push(n);
        if (n < 4) throw new Error('x');
        return 'done';
      },
      { ...opts, sleep },
    );
    expect(res).toBe('done');
    expect(attempts).toEqual([1, 2, 3, 4]);
    expect(sleeps).toEqual([100, 200, 350]);
  });

  it('uses custom factor', async () => {
    const sleeps: number[] = [];
    await expect(
      retry(
        () => {
          throw new Error('x');
        },
        {
          maxAttempts: 4,
          baseDelayMs: 10,
          maxDelayMs: 1000,
          factor: 3,
          sleep: async (ms) => {
            sleeps.push(ms);
          },
        },
      ),
    ).rejects.toThrow('x');
    expect(sleeps).toEqual([10, 30, 90]);
  });

  it('throws last error after maxAttempts, no trailing sleep', async () => {
    const sleep = vi.fn(async () => {});
    const fn = vi.fn((n: number) => {
      throw new Error(`fail ${n}`);
    });
    await expect(retry(fn, { ...opts, maxAttempts: 3, sleep })).rejects.toThrow('fail 3');
    expect(fn).toHaveBeenCalledTimes(3);
    expect(sleep).toHaveBeenCalledTimes(2);
  });

  it('stops when shouldRetry returns false', async () => {
    const fn = vi.fn(() => {
      throw new Error('fatal');
    });
    const shouldRetry = vi.fn(() => false);
    await expect(retry(fn, { ...opts, shouldRetry, sleep: async () => {} })).rejects.toThrow('fatal');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(shouldRetry).toHaveBeenCalledWith(expect.any(Error), 1);
  });

  it('maxAttempts 1 never retries', async () => {
    const fn = vi.fn(() => Promise.reject(new Error('e')));
    await expect(retry(fn, { ...opts, maxAttempts: 1 })).rejects.toThrow('e');
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('uses real setTimeout by default', async () => {
    let n = 0;
    const res = await retry(
      () => {
        if (++n < 2) throw new Error('x');
        return n;
      },
      { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: 1 },
    );
    expect(res).toBe(2);
  });

  it.each([
    { ...opts, maxAttempts: 0 },
    { ...opts, maxAttempts: 1.5 },
    { ...opts, maxAttempts: NaN },
    { ...opts, baseDelayMs: -1 },
    { ...opts, baseDelayMs: NaN },
    { ...opts, maxDelayMs: -1 },
    { ...opts, maxDelayMs: Infinity },
    { ...opts, factor: 0.5 },
    { ...opts, factor: NaN },
  ])('rejects invalid options with RangeError before running fn: %j', async (o) => {
    const fn = vi.fn();
    await expect(retry(fn, o)).rejects.toBeInstanceOf(RangeError);
    expect(fn).not.toHaveBeenCalled();
  });
});
