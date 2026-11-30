import { describe, it, expect, vi } from 'vitest';
import { retry } from '../src/index';

const base = { maxAttempts: 4, baseDelayMs: 100, maxDelayMs: 500 };
const fail = (msg = 'x'): never => {
  throw new Error(msg);
};

describe('retry', () => {
  it('returns first success without sleeping', async () => {
    const sleep = vi.fn(async () => {});
    expect(await retry((a) => a, { ...base, sleep })).toBe(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('backs off exponentially, capped, passing attempt numbers', async () => {
    const sleeps: number[] = [];
    const attempts: number[] = [];
    const r = await retry(
      (a) => {
        attempts.push(a);
        if (a < 5) fail();
        return 'ok';
      },
      { ...base, maxAttempts: 5, sleep: async (ms) => void sleeps.push(ms) },
    );
    expect(r).toBe('ok');
    expect(attempts).toEqual([1, 2, 3, 4, 5]);
    expect(sleeps).toEqual([100, 200, 400, 500]);
  });

  it('uses custom factor', async () => {
    const sleeps: number[] = [];
    await expect(
      retry(() => fail(), { ...base, maxAttempts: 3, factor: 3, sleep: async (ms) => void sleeps.push(ms) }),
    ).rejects.toThrow('x');
    expect(sleeps).toEqual([100, 300]);
  });

  it('gives up after maxAttempts with last error', async () => {
    const fn = vi.fn(async (a: number) => fail('e' + a));
    await expect(retry(fn, { ...base, maxAttempts: 3, sleep: async () => {} })).rejects.toThrow('e3');
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it('maxAttempts 1 does not retry or sleep', async () => {
    const sleep = vi.fn(async () => {});
    await expect(retry(() => fail('a'), { ...base, maxAttempts: 1, sleep })).rejects.toThrow('a');
    expect(sleep).not.toHaveBeenCalled();
  });

  it('stops when shouldRetry says no', async () => {
    const fn = vi.fn(() => fail('fatal'));
    const shouldRetry = vi.fn(() => false);
    await expect(retry(fn, { ...base, shouldRetry, sleep: async () => {} })).rejects.toThrow('fatal');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(shouldRetry).toHaveBeenCalledWith(expect.any(Error), 1);
  });

  it('works with the default sleep', async () => {
    let n = 0;
    const r = await retry(
      () => {
        if (++n < 2) fail();
        return n;
      },
      { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: 1 },
    );
    expect(r).toBe(2);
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
