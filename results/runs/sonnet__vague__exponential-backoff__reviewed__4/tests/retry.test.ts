import { describe, it, expect, vi } from 'vitest';
import { retry } from '../src/index';

const base = { maxAttempts: 4, baseDelayMs: 100, maxDelayMs: 350 };
const fail = (msg: string): never => {
  throw new Error(msg);
};

describe('retry', () => {
  it('returns first success without sleeping', async () => {
    const sleep = vi.fn(async () => {});
    expect(await retry(() => 'ok', { ...base, sleep })).toBe('ok');
    expect(sleep).not.toHaveBeenCalled();
  });

  it('passes attempt numbers and backs off with cap', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const seen: number[] = [];
    const r = await retry(
      async (a) => {
        seen.push(a);
        if (a < 4) throw new Error('x' + a);
        return 'done';
      },
      { ...base, sleep },
    );
    expect(r).toBe('done');
    expect(seen).toEqual([1, 2, 3, 4]);
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 200, 350]);
  });

  it('uses custom factor', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    await expect(
      retry(() => fail('e'), { maxAttempts: 3, baseDelayMs: 10, maxDelayMs: 1000, factor: 3, sleep }),
    ).rejects.toThrow('e');
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([10, 30]);
  });

  it('throws last error after maxAttempts', async () => {
    const sleep = vi.fn(async () => {});
    let n = 0;
    await expect(retry(() => fail('e' + ++n), { ...base, sleep })).rejects.toThrow('e4');
    expect(n).toBe(4);
    expect(sleep).toHaveBeenCalledTimes(3);
  });

  it('stops when shouldRetry says no', async () => {
    const sleep = vi.fn(async () => {});
    const shouldRetry = vi.fn((_e: unknown, a: number) => a < 2);
    let n = 0;
    await expect(retry(() => fail('e' + ++n), { ...base, sleep, shouldRetry })).rejects.toThrow('e2');
    expect(shouldRetry).toHaveBeenCalledWith(expect.any(Error), 1);
    expect(n).toBe(2);
  });

  it('maxAttempts 1 runs once', async () => {
    let n = 0;
    await expect(
      retry(() => { n++; return fail('a'); }, { ...base, maxAttempts: 1 }),
    ).rejects.toThrow('a');
    expect(n).toBe(1);
  });

  it('works with default sleep', async () => {
    let n = 0;
    const r = await retry(() => { if (++n < 2) fail('a'); return n; }, { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: 1 });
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
  ])('rejects invalid options %o with RangeError before calling fn', async (bad) => {
    const fn = vi.fn();
    await expect(retry(fn, { ...base, ...bad })).rejects.toBeInstanceOf(RangeError);
    expect(fn).not.toHaveBeenCalled();
  });
});
