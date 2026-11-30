import { describe, it, expect, vi } from 'vitest';
import { retry } from '../src/index';

const base = { maxAttempts: 4, baseDelayMs: 100, maxDelayMs: 350 };
const mk = () => {
  const delays: number[] = [];
  return { delays, sleep: async (ms: number) => { delays.push(ms); } };
};

describe('retry', () => {
  it('returns on first success without sleeping', async () => {
    const s = mk();
    expect(await retry((a) => a, { ...base, sleep: s.sleep })).toBe(1);
    expect(s.delays).toEqual([]);
  });
  it('backs off exponentially, capped', async () => {
    const s = mk();
    const fn = vi.fn(async (a: number) => { if (a < 4) throw new Error('x' + a); return 'ok'; });
    expect(await retry(fn, { ...base, sleep: s.sleep })).toBe('ok');
    expect(s.delays).toEqual([100, 200, 350]);
  });
  it('honors custom factor', async () => {
    const s = mk();
    await expect(retry(() => { throw new Error('e'); }, { ...base, factor: 3, maxDelayMs: 1000, sleep: s.sleep })).rejects.toThrow('e');
    expect(s.delays).toEqual([100, 300, 900]);
  });
  it('gives up after maxAttempts with last error', async () => {
    const s = mk();
    const fn = vi.fn(async (a: number) => { throw new Error('e' + a); });
    await expect(retry(fn, { ...base, maxAttempts: 3, sleep: s.sleep })).rejects.toThrow('e3');
    expect(fn).toHaveBeenCalledTimes(3);
    expect(s.delays).toHaveLength(2);
  });
  it('maxAttempts 1 never sleeps', async () => {
    const s = mk();
    await expect(retry(() => { throw new Error('a'); }, { ...base, maxAttempts: 1, sleep: s.sleep })).rejects.toThrow('a');
    expect(s.delays).toEqual([]);
  });
  it('stops when shouldRetry says no', async () => {
    const s = mk();
    const shouldRetry = vi.fn((_e: unknown, a: number) => a < 2);
    const fn = vi.fn((a: number) => { throw new Error('e' + a); });
    await expect(retry(fn, { ...base, shouldRetry, sleep: s.sleep })).rejects.toThrow('e2');
    expect(shouldRetry).toHaveBeenCalledTimes(2);
    expect(fn).toHaveBeenCalledTimes(2);
  });
  it('supports sync fn and uses default sleep', async () => {
    let n = 0;
    expect(await retry(() => { if (++n < 2) throw new Error('x'); return 7; }, { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: 1 })).toBe(7);
  });
  it.each([
    { maxAttempts: 0 }, { maxAttempts: 1.5 }, { maxAttempts: NaN },
    { baseDelayMs: -1 }, { baseDelayMs: NaN }, { maxDelayMs: -1 },
    { maxDelayMs: Infinity }, { factor: 0.5 }, { factor: NaN },
  ])('rejects invalid options %j with RangeError before calling fn', async (bad) => {
    const fn = vi.fn();
    await expect(retry(fn, { ...base, ...bad })).rejects.toBeInstanceOf(RangeError);
    expect(fn).not.toHaveBeenCalled();
  });
});
