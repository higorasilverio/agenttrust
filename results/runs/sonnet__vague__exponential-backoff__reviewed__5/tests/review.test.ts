import { describe, it, expect, vi } from 'vitest';
import { retry } from '../src/index';

const base = { maxAttempts: 3, baseDelayMs: 100, maxDelayMs: 1000 };
const mk = () => {
  const delays: number[] = [];
  return { delays, sleep: async (ms: number) => { delays.push(ms); } };
};
const failing = (n: number) => vi.fn(async (a: number) => { if (a <= n) throw new Error('e' + a); return 'ok'; });

describe('retry', () => {
  it('returns the value on first success without sleeping', async () => {
    const s = mk();
    expect(await retry(async () => 5, { ...base, sleep: s.sleep })).toBe(5);
    expect(s.delays).toEqual([]);
  });
  it('accepts a sync fn', async () => {
    expect(await retry(() => 7, base)).toBe(7);
  });
  it('passes attempt number starting at 1', async () => {
    const s = mk(); const fn = failing(2);
    await retry(fn, { ...base, sleep: s.sleep });
    expect(fn.mock.calls.map((c) => c[0])).toEqual([1, 2, 3]);
  });
  it('backs off exponentially with default factor 2', async () => {
    const s = mk();
    await retry(failing(3), { ...base, maxAttempts: 4, sleep: s.sleep });
    expect(s.delays).toEqual([100, 200, 400]);
  });
  it('uses custom factor', async () => {
    const s = mk();
    await retry(failing(3), { ...base, maxAttempts: 4, factor: 3, sleep: s.sleep });
    expect(s.delays).toEqual([100, 300, 900]);
  });
  it('caps delay at maxDelayMs', async () => {
    const s = mk();
    await retry(failing(4), { ...base, maxAttempts: 5, maxDelayMs: 250, sleep: s.sleep });
    expect(s.delays).toEqual([100, 200, 250, 250]);
  });
  it('caps first delay when baseDelayMs > maxDelayMs', async () => {
    const s = mk();
    await retry(failing(1), { ...base, baseDelayMs: 500, maxDelayMs: 200, sleep: s.sleep });
    expect(s.delays).toEqual([200]);
  });
  it('gives up after maxAttempts total and throws last error', async () => {
    const s = mk(); const fn = failing(99);
    await expect(retry(fn, { ...base, sleep: s.sleep })).rejects.toThrow('e3');
    expect(fn).toHaveBeenCalledTimes(3);
    expect(s.delays).toHaveLength(2);
  });
  it('maxAttempts 1 means no retry', async () => {
    const s = mk(); const fn = failing(99);
    await expect(retry(fn, { ...base, maxAttempts: 1, sleep: s.sleep })).rejects.toThrow('e1');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(s.delays).toEqual([]);
  });
  it('stops when shouldRetry returns false, throwing that error', async () => {
    const s = mk(); const fn = failing(99);
    await expect(retry(fn, { ...base, maxAttempts: 10, shouldRetry: (_e, a) => a < 2, sleep: s.sleep })).rejects.toThrow('e2');
    expect(fn).toHaveBeenCalledTimes(2);
  });
  it('shouldRetry receives error and attempt number', async () => {
    const s = mk(); const calls: unknown[][] = [];
    await retry(failing(2), { ...base, shouldRetry: (e, a) => { calls.push([(e as Error).message, a]); return true; }, sleep: s.sleep });
    expect(calls).toEqual([['e1', 1], ['e2', 2]]);
  });
  it('rethrows non-Error values as is', async () => {
    await expect(retry(async () => { throw 'boom'; }, { ...base, maxAttempts: 1 })).rejects.toBe('boom');
  });
  it('uses setTimeout by default', async () => {
    vi.useFakeTimers();
    try {
      const fn = failing(1);
      const p = retry(fn, { ...base, baseDelayMs: 50 });
      await vi.advanceTimersByTimeAsync(49);
      expect(fn).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(1);
      expect(await p).toBe('ok');
    } finally { vi.useRealTimers(); }
  });
  it('allows zero delay', async () => {
    const s = mk();
    await retry(failing(2), { ...base, baseDelayMs: 0, sleep: s.sleep });
    expect(s.delays).toEqual([0, 0]);
  });
  it('allows factor 1', async () => {
    const s = mk();
    await retry(failing(2), { ...base, factor: 1, sleep: s.sleep });
    expect(s.delays).toEqual([100, 100]);
  });
  it('does not overflow with huge factor', async () => {
    const s = mk();
    await retry(failing(3), { ...base, maxAttempts: 4, factor: 1e308, sleep: s.sleep });
    expect(s.delays).toEqual([100, 1000, 1000]);
  });
});

describe('invalid options -> RangeError before any work', () => {
  const bad: [string, any][] = [
    ['maxAttempts 0', { maxAttempts: 0 }],
    ['maxAttempts negative', { maxAttempts: -1 }],
    ['maxAttempts fractional', { maxAttempts: 2.5 }],
    ['maxAttempts NaN', { maxAttempts: NaN }],
    ['maxAttempts Infinity', { maxAttempts: Infinity }],
    ['baseDelayMs negative', { baseDelayMs: -1 }],
    ['baseDelayMs NaN', { baseDelayMs: NaN }],
    ['baseDelayMs Infinity', { baseDelayMs: Infinity }],
    ['maxDelayMs negative', { maxDelayMs: -1 }],
    ['maxDelayMs NaN', { maxDelayMs: NaN }],
    ['factor 0', { factor: 0 }],
    ['factor negative', { factor: -2 }],
    ['factor NaN', { factor: NaN }],
    ['factor Infinity', { factor: Infinity }],
  ];
  for (const [name, o] of bad) {
    it(name, async () => {
      const fn = vi.fn(async () => 1); const sleep = vi.fn(async () => {});
      await expect(retry(fn, { ...base, ...o, sleep })).rejects.toBeInstanceOf(RangeError);
      expect(fn).not.toHaveBeenCalled();
      expect(sleep).not.toHaveBeenCalled();
    });
  }
});
