import { describe, it, expect, vi } from 'vitest';
import { retry } from '../src/index';

const base = { maxAttempts: 4, baseDelayMs: 100, maxDelayMs: 350 };

describe('retry', () => {
  it('returns on first success, passing attempt 1', async () => {
    const fn = vi.fn().mockResolvedValue('ok');
    const sleep = vi.fn();
    expect(await retry(fn, { ...base, sleep })).toBe('ok');
    expect(fn).toHaveBeenCalledWith(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('backs off exponentially, capped at maxDelayMs', async () => {
    const delays: number[] = [];
    const sleep = async (ms: number) => {
      delays.push(ms);
    };
    await expect(
      retry(
        () => {
          throw new Error('x');
        },
        { ...base, maxAttempts: 5, sleep },
      ),
    ).rejects.toThrow('x');
    expect(delays).toEqual([100, 200, 350, 350]);
  });

  it('uses custom factor and succeeds later', async () => {
    const delays: number[] = [];
    const fn = vi.fn((a: number) => {
      if (a < 3) throw new Error('f' + a);
      return a;
    });
    const r = await retry(fn, {
      ...base,
      factor: 3,
      sleep: async (ms) => {
        delays.push(ms);
      },
    });
    expect(r).toBe(3);
    expect(delays).toEqual([100, 300]);
  });

  it('gives up after maxAttempts with last error', async () => {
    const fn = vi.fn((a: number) => Promise.reject(new Error('e' + a)));
    await expect(retry(fn, { ...base, maxAttempts: 3, sleep: async () => {} })).rejects.toThrow('e3');
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it('stops when shouldRetry says no', async () => {
    const fn = vi.fn((a: number) => Promise.reject(new Error('e' + a)));
    const shouldRetry = vi.fn((_e: unknown, a: number) => a < 2);
    await expect(retry(fn, { ...base, shouldRetry, sleep: async () => {} })).rejects.toThrow('e2');
    expect(fn).toHaveBeenCalledTimes(2);
    expect(shouldRetry).toHaveBeenCalledWith(expect.any(Error), 1);
  });

  it('uses real setTimeout by default', async () => {
    const fn = vi.fn((a: number) => {
      if (a < 2) throw new Error('x');
      return 'done';
    });
    expect(await retry(fn, { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: 1 })).toBe('done');
  });

  it('maxAttempts 1 does not retry', async () => {
    const fn = vi.fn(() => {
      throw new Error('once');
    });
    await expect(retry(fn, { ...base, maxAttempts: 1 })).rejects.toThrow('once');
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it.each([
    { maxAttempts: 0 },
    { maxAttempts: 1.5 },
    { maxAttempts: NaN },
    { baseDelayMs: -1 },
    { baseDelayMs: NaN },
    { maxDelayMs: -5 },
    { maxDelayMs: Infinity },
    { factor: 0.5 },
    { factor: NaN },
  ])('rejects invalid options %j with RangeError before calling fn', async (bad) => {
    const fn = vi.fn();
    await expect(retry(fn, { ...base, ...bad })).rejects.toBeInstanceOf(RangeError);
    expect(fn).not.toHaveBeenCalled();
  });
});
