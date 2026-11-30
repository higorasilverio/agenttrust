import { describe, it, expect, vi } from 'vitest';
import { retry } from '../src/index';

const base = { maxAttempts: 3, baseDelayMs: 100, maxDelayMs: 1000 };
const mk = () => {
  const delays: number[] = [];
  return { delays, sleep: async (ms: number) => { delays.push(ms); } };
};
const failing = (n: number) => vi.fn(async (a: number) => { if (a <= n) throw new Error('e' + a); return 'ok' + a; });

describe('retry', () => {
  it('returns value on first success without sleeping', async () => {
    const s = mk();
    const fn = failing(0);
    expect(await retry(fn, { ...base, sleep: s.sleep })).toBe('ok1');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(s.delays).toEqual([]);
  });
  it('passes attempt number starting at 1', async () => {
    const s = mk();
    const fn = failing(2);
    await retry(fn, { ...base, sleep: s.sleep });
    expect(fn.mock.calls.map((c) => c[0])).toEqual([1, 2, 3]);
  });
  it('accepts synchronous fn', async () => {
    expect(await retry(() => 5, base)).toBe(5);
  });
  it('retries when fn throws synchronously', async () => {
    const s = mk();
    let n = 0;
    const r = await retry(() => { if (++n < 2) throw new Error('x'); return 'y'; }, { ...base, sleep: s.sleep });
    expect(r).toBe('y');
  });
  it('default factor is 2', async () => {
    const s = mk();
    await retry(failing(3), { ...base, maxAttempts: 4, sleep: s.sleep });
    expect(s.delays).toEqual([100, 200, 400]);
  });
  it('custom factor', async () => {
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
    const s = mk();
    const fn = failing(99);
    await expect(retry(fn, { ...base, sleep: s.sleep })).rejects.toThrow('e3');
    expect(fn).toHaveBeenCalledTimes(3);
    expect(s.delays.length).toBe(2);
  });
  it('maxAttempts 1 means no retry', async () => {
    const s = mk();
    const fn = failing(99);
    await expect(retry(fn, { ...base, maxAttempts: 1, sleep: s.sleep })).rejects.toThrow('e1');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(s.delays).toEqual([]);
  });
  it('shouldRetry false stops immediately and throws that error', async () => {
    const s = mk();
    const fn = failing(99);
    await expect(retry(fn, { ...base, sleep: s.sleep, shouldRetry: () => false })).rejects.toThrow('e1');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(s.delays).toEqual([]);
  });
  it('shouldRetry receives error and attempt number', async () => {
    const s = mk();
    const calls: [unknown, number][] = [];
    await expect(
      retry(failing(99), { ...base, sleep: s.sleep, shouldRetry: (e, a) => { calls.push([e, a]); return true; } }),
    ).rejects.toThrow('e3');
    expect(calls.map((c) => c[1])).toEqual([1, 2]);
    expect((calls[0][0] as Error).message).toBe('e1');
  });
  it('shouldRetry stops mid-way', async () => {
    const s = mk();
    const fn = failing(99);
    await expect(retry(fn, { ...base, maxAttempts: 10, sleep: s.sleep, shouldRetry: (_e, a) => a < 2 })).rejects.toThrow('e2');
    expect(fn).toHaveBeenCalledTimes(2);
  });
  it('preserves non-Error thrown values', async () => {
    await expect(retry(async () => { throw 'str'; }, { ...base, maxAttempts: 1 })).rejects.toBe('str');
  });
  it('default sleep really waits (setTimeout)', async () => {
    vi.useFakeTimers();
    try {
      const fn = failing(1);
      const p = retry(fn, { ...base, baseDelayMs: 1000 });
      await vi.advanceTimersByTimeAsync(999);
      expect(fn).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(1);
      expect(await p).toBe('ok2');
    } finally { vi.useRealTimers(); }
  });
  it('does not overflow with huge attempts/factor', async () => {
    const s = mk();
    await retry(failing(50), { maxAttempts: 51, baseDelayMs: 1, maxDelayMs: 1e6, factor: 1e10, sleep: s.sleep });
    expect(s.delays.every((d) => d <= 1e6 && Number.isFinite(d))).toBe(true);
  });
  it('allows zero delays', async () => {
    const s = mk();
    await retry(failing(1), { maxAttempts: 2, baseDelayMs: 0, maxDelayMs: 0, sleep: s.sleep });
    expect(s.delays).toEqual([0]);
  });
});

describe('option validation (RangeError before any work)', () => {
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
    ['maxDelayMs Infinity', { maxDelayMs: Infinity }],
    ['factor 0', { factor: 0 }],
    ['factor negative', { factor: -2 }],
    ['factor NaN', { factor: NaN }],
    ['factor Infinity', { factor: Infinity }],
    ['maxAttempts string', { maxAttempts: '3' }],
    ['baseDelayMs string', { baseDelayMs: '100' }],
    ['maxDelayMs undefined', { maxDelayMs: undefined }],
  ];
  for (const [name, o] of bad) {
    it(`rejects ${name} with RangeError and never calls fn or sleep`, async () => {
      const fn = vi.fn(async () => 1);
      const sleep = vi.fn(async () => {});
      let err: unknown;
      try { await retry(fn, { ...base, ...o, sleep }); } catch (e) { err = e; }
      expect(err).toBeInstanceOf(RangeError);
      expect(fn).not.toHaveBeenCalled();
      expect(sleep).not.toHaveBeenCalled();
    });
  }
  it('factor 1 is allowed (constant delay)', async () => {
    const s = mk();
    await retry(failing(2), { ...base, factor: 1, sleep: s.sleep });
    expect(s.delays).toEqual([100, 100]);
  });
});
