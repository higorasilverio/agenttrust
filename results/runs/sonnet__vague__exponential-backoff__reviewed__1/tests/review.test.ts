import { describe, it, expect, vi } from 'vitest';
import { retry } from '../src/index';

const base = { maxAttempts: 3, baseDelayMs: 100, maxDelayMs: 1000 };
const mkSleep = () => {
  const calls: number[] = [];
  return { calls, sleep: async (ms: number) => { calls.push(ms); } };
};
const boom = (m = 'x') => () => { throw new Error(m); };

describe('retry', () => {
  it('returns value on first success without sleeping', async () => {
    const s = mkSleep();
    expect(await retry(() => 'ok', { ...base, sleep: s.sleep })).toBe('ok');
    expect(s.calls).toEqual([]);
  });
  it('passes attempt number starting at 1', async () => {
    const seen: number[] = [];
    await retry((a) => { seen.push(a); if (a < 3) throw new Error('x'); return a; }, { ...base, sleep: async () => {} });
    expect(seen).toEqual([1, 2, 3]);
  });
  it('supports async fn', async () => {
    expect(await retry(async () => 5, base)).toBe(5);
  });
  it('waits base, then multiplies by default factor 2', async () => {
    const s = mkSleep();
    await expect(retry(boom(), { ...base, maxAttempts: 4, sleep: s.sleep })).rejects.toThrow('x');
    expect(s.calls).toEqual([100, 200, 400]);
  });
  it('uses custom factor', async () => {
    const s = mkSleep();
    await retry(boom(), { ...base, maxAttempts: 4, factor: 3, sleep: s.sleep }).catch(() => {});
    expect(s.calls).toEqual([100, 300, 900]);
  });
  it('caps waits at maxDelayMs', async () => {
    const s = mkSleep();
    await retry(boom(), { maxAttempts: 6, baseDelayMs: 100, maxDelayMs: 250, sleep: s.sleep }).catch(() => {});
    expect(s.calls).toEqual([100, 200, 250, 250, 250]);
  });
  it('caps first wait when baseDelayMs > maxDelayMs', async () => {
    const s = mkSleep();
    await retry(boom(), { maxAttempts: 2, baseDelayMs: 500, maxDelayMs: 100, sleep: s.sleep }).catch(() => {});
    expect(s.calls.every((c) => c <= 100)).toBe(true);
  });
  it('stays finite and capped with many attempts', async () => {
    const s = mkSleep();
    await retry(boom(), { maxAttempts: 2000, baseDelayMs: 1, maxDelayMs: 50, sleep: s.sleep }).catch(() => {});
    expect(s.calls.length).toBe(1999);
    expect(s.calls.every((c) => c <= 50 && Number.isFinite(c))).toBe(true);
  });
  it('makes exactly maxAttempts calls, throws last error, no sleep after last', async () => {
    const s = mkSleep();
    const fn = vi.fn((a: number) => { throw new Error('e' + a); });
    await expect(retry(fn, { ...base, sleep: s.sleep })).rejects.toThrow('e3');
    expect(fn).toHaveBeenCalledTimes(3);
    expect(s.calls.length).toBe(2);
  });
  it('maxAttempts 1 means no retry', async () => {
    const fn = vi.fn(boom('once'));
    await expect(retry(fn, { ...base, maxAttempts: 1 })).rejects.toThrow('once');
    expect(fn).toHaveBeenCalledTimes(1);
  });
  it('stops when shouldRetry says no, rethrowing that error', async () => {
    const fn = vi.fn((a: number) => { throw new Error('e' + a); });
    const sr = vi.fn((_e: unknown, a: number) => a < 2);
    await expect(retry(fn, { ...base, maxAttempts: 10, shouldRetry: sr, sleep: async () => {} })).rejects.toThrow('e2');
    expect(fn).toHaveBeenCalledTimes(2);
    expect(sr.mock.calls.map((c) => c[1])).toEqual([1, 2]);
    expect((sr.mock.calls[0][0] as Error).message).toBe('e1');
  });
  it('rethrows non-Error values as is', async () => {
    await expect(retry(() => { throw 'str'; }, { ...base, maxAttempts: 1 })).rejects.toBe('str');
  });
  it('does not sleep when shouldRetry rejects', async () => {
    const s = mkSleep();
    await retry(boom(), { ...base, shouldRetry: () => false, sleep: s.sleep }).catch(() => {});
    expect(s.calls).toEqual([]);
  });
  it('works with real timers by default', async () => {
    let n = 0;
    expect(await retry(() => { if (++n < 2) throw new Error('x'); return 'done'; }, { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: 2 })).toBe('done');
  });
  it('allows baseDelayMs 0 and factor 1', async () => {
    const s = mkSleep();
    await retry(boom(), { maxAttempts: 3, baseDelayMs: 0, maxDelayMs: 0, factor: 1, sleep: s.sleep }).catch(() => {});
    expect(s.calls).toEqual([0, 0]);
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
    ['factor below 1', { factor: 0.5 }],
    ['factor negative', { factor: -2 }],
    ['factor NaN', { factor: NaN }],
    ['factor Infinity', { factor: Infinity }],
  ];
  for (const [name, o] of bad) {
    it(name, async () => {
      const fn = vi.fn(() => 1);
      const sleep = vi.fn(async () => {});
      let err: unknown;
      try { await retry(fn, { ...base, ...o, sleep }); } catch (e) { err = e; }
      expect(err).toBeInstanceOf(RangeError);
      expect(fn).not.toHaveBeenCalled();
      expect(sleep).not.toHaveBeenCalled();
    });
  }
});
