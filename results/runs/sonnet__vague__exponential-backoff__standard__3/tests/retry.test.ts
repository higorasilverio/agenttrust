import { describe, it, expect, vi } from 'vitest';
import { retry } from '../src/index';

const base = { maxAttempts: 4, baseDelayMs: 100, maxDelayMs: 350 };
const mk = () => {
  const delays: number[] = [];
  return { delays, sleep: async (ms: number) => void delays.push(ms) };
};

describe('retry', () => {
  it('returns first success without sleeping', async () => {
    const s = mk();
    const fn = vi.fn(async () => 'ok');
    expect(await retry(fn, { ...base, sleep: s.sleep })).toBe('ok');
    expect(fn).toHaveBeenCalledWith(1);
    expect(s.delays).toEqual([]);
  });

  it('supports sync fn', async () => {
    expect(await retry(() => 5, { ...base })).toBe(5);
  });

  it('backs off exponentially, capped, passing attempt numbers', async () => {
    const s = mk();
    const seen: number[] = [];
    const r = await retry(
      async (a) => {
        seen.push(a);
        if (a < 4) throw new Error('x');
        return 'done';
      },
      { ...base, sleep: s.sleep },
    );
    expect(r).toBe('done');
    expect(seen).toEqual([1, 2, 3, 4]);
    expect(s.delays).toEqual([100, 200, 350]);
  });

  it('uses custom factor', async () => {
    const s = mk();
    await retry(
      async (a) => {
        if (a < 3) throw new Error('x');
      },
      { ...base, factor: 3, sleep: s.sleep },
    );
    expect(s.delays).toEqual([100, 300]);
  });

  it('throws last error after maxAttempts', async () => {
    const s = mk();
    const fn = vi.fn(async (a: number) => {
      throw new Error('e' + a);
    });
    await expect(retry(fn, { ...base, maxAttempts: 3, sleep: s.sleep })).rejects.toThrow('e3');
    expect(fn).toHaveBeenCalledTimes(3);
    expect(s.delays).toHaveLength(2);
  });

  it('maxAttempts 1 never sleeps', async () => {
    const s = mk();
    await expect(
      retry(
        () => {
          throw new Error('a');
        },
        { ...base, maxAttempts: 1, sleep: s.sleep },
      ),
    ).rejects.toThrow('a');
    expect(s.delays).toEqual([]);
  });

  it('stops when shouldRetry says no', async () => {
    const s = mk();
    const should = vi.fn((e: unknown) => (e as Error).message !== 'fatal');
    const fn = vi.fn(async (a: number) => {
      throw new Error(a === 2 ? 'fatal' : 'tmp');
    });
    await expect(retry(fn, { ...base, shouldRetry: should, sleep: s.sleep })).rejects.toThrow('fatal');
    expect(fn).toHaveBeenCalledTimes(2);
    expect(should).toHaveBeenCalledWith(expect.any(Error), 1);
  });

  it('works with real timers by default', async () => {
    let n = 0;
    const r = await retry(
      () => {
        if (++n < 2) throw new Error('x');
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
  ])('rejects invalid options %o with RangeError before calling fn', async (bad) => {
    const fn = vi.fn(async () => 1);
    await expect(retry(fn, { ...base, ...bad })).rejects.toBeInstanceOf(RangeError);
    expect(fn).not.toHaveBeenCalled();
  });
});
