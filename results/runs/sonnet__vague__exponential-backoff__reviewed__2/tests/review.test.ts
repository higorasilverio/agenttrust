import { describe, it, expect, vi } from 'vitest';
import { retry } from '../src/index';

const base = { maxAttempts: 3, baseDelayMs: 10, maxDelayMs: 1000 };
const rec = () => {
  const delays: number[] = [];
  return { delays, sleep: async (ms: number) => { delays.push(ms); } };
};

describe('retry', () => {
  it('returns value on first success without sleeping', async () => {
    const r = rec();
    expect(await retry(() => 'ok', { ...base, sleep: r.sleep })).toBe('ok');
    expect(r.delays).toEqual([]);
  });
  it('passes attempt numbers starting at 1', async () => {
    const seen: number[] = [];
    await retry((a) => { seen.push(a); if (a < 3) throw new Error('x'); }, { ...base, sleep: rec().sleep });
    expect(seen).toEqual([1, 2, 3]);
  });
  it('supports async fn', async () => {
    expect(await retry(async (a) => { if (a < 2) throw new Error('x'); return a; }, { ...base, sleep: rec().sleep })).toBe(2);
  });
  it('backs off exponentially with default factor 2', async () => {
    const r = rec();
    await expect(retry(() => { throw new Error('x'); }, { ...base, maxAttempts: 4, sleep: r.sleep })).rejects.toThrow('x');
    expect(r.delays).toEqual([10, 20, 40]);
  });
  it('uses custom factor', async () => {
    const r = rec();
    await retry(() => { throw new Error('x'); }, { ...base, maxAttempts: 4, factor: 3, sleep: r.sleep }).catch(() => {});
    expect(r.delays).toEqual([10, 30, 90]);
  });
  it('caps delay at maxDelayMs', async () => {
    const r = rec();
    await retry(() => { throw new Error('x'); }, { maxAttempts: 5, baseDelayMs: 10, maxDelayMs: 25, sleep: r.sleep }).catch(() => {});
    expect(r.delays).toEqual([10, 20, 25, 25]);
  });
  it('caps first delay when baseDelayMs > maxDelayMs', async () => {
    const r = rec();
    await retry(() => { throw new Error('x'); }, { maxAttempts: 3, baseDelayMs: 100, maxDelayMs: 50, sleep: r.sleep }).catch(() => {});
    expect(r.delays).toEqual([50, 50]);
  });
  it('makes exactly maxAttempts attempts and rethrows last error', async () => {
    const fn = vi.fn((a: number) => { throw new Error('e' + a); });
    await expect(retry(fn, { ...base, sleep: rec().sleep })).rejects.toThrow('e3');
    expect(fn).toHaveBeenCalledTimes(3);
  });
  it('maxAttempts 1 does not retry or sleep', async () => {
    const r = rec();
    const fn = vi.fn(() => { throw new Error('once'); });
    await expect(retry(fn, { ...base, maxAttempts: 1, sleep: r.sleep })).rejects.toThrow('once');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(r.delays).toEqual([]);
  });
  it('stops when shouldRetry says no, throwing that error', async () => {
    const fn = vi.fn((a: number) => { throw new Error('e' + a); });
    await expect(retry(fn, { ...base, maxAttempts: 10, shouldRetry: (_e, a) => a < 2, sleep: rec().sleep })).rejects.toThrow('e2');
    expect(fn).toHaveBeenCalledTimes(2);
  });
  it('shouldRetry receives error and attempt', async () => {
    const calls: [unknown, number][] = [];
    const err = new Error('x');
    await retry(() => { throw err; }, { ...base, shouldRetry: (e, a) => { calls.push([e, a]); return true; }, sleep: rec().sleep }).catch(() => {});
    expect(calls[0]).toEqual([err, 1]);
    expect(calls[1]).toEqual([err, 2]);
  });
  it('rethrows non-Error values as is', async () => {
    await expect(retry(() => { throw 'str'; }, { ...base, maxAttempts: 1 })).rejects.toBe('str');
  });
  it('uses setTimeout by default', async () => {
    vi.useFakeTimers();
    try {
      let n = 0;
      const p = retry(() => { if (++n < 2) throw new Error('x'); return 'done'; }, { ...base, baseDelayMs: 100 });
      await vi.advanceTimersByTimeAsync(99);
      expect(n).toBe(1);
      await vi.advanceTimersByTimeAsync(1);
      expect(await p).toBe('done');
    } finally { vi.useRealTimers(); }
  });
  it('waits for sleep before the next attempt', async () => {
    const order: string[] = [];
    await retry((a) => { order.push('fn' + a); if (a < 2) throw new Error('x'); }, {
      ...base, sleep: async () => { order.push('sleep'); },
    });
    expect(order).toEqual(['fn1', 'sleep', 'fn2']);
  });

  describe('invalid options -> RangeError before any work', () => {
    const bad: [string, object][] = [
      ['maxAttempts 0', { maxAttempts: 0 }],
      ['maxAttempts negative', { maxAttempts: -1 }],
      ['maxAttempts fractional', { maxAttempts: 1.5 }],
      ['maxAttempts NaN', { maxAttempts: NaN }],
      ['maxAttempts Infinity', { maxAttempts: Infinity }],
      ['baseDelayMs negative', { baseDelayMs: -1 }],
      ['baseDelayMs NaN', { baseDelayMs: NaN }],
      ['maxDelayMs negative', { maxDelayMs: -1 }],
      ['maxDelayMs NaN', { maxDelayMs: NaN }],
      ['factor 0', { factor: 0 }],
      ['factor negative', { factor: -2 }],
      ['factor NaN', { factor: NaN }],
      ['factor Infinity', { factor: Infinity }],
    ];
    for (const [name, o] of bad) {
      it(name, async () => {
        const fn = vi.fn(() => 'ok');
        await expect(retry(fn, { ...base, ...o })).rejects.toBeInstanceOf(RangeError);
        expect(fn).not.toHaveBeenCalled();
      });
    }
  });

  it('zero delays are valid', async () => {
    const r = rec();
    await retry((a) => { if (a < 2) throw new Error('x'); }, { maxAttempts: 2, baseDelayMs: 0, maxDelayMs: 0, sleep: r.sleep });
    expect(r.delays).toEqual([0]);
  });
  it('concurrent calls do not share state', async () => {
    const r1 = rec(), r2 = rec();
    const f = (a: number) => { if (a < 3) throw new Error('x'); return a; };
    await Promise.all([
      retry(f, { ...base, sleep: r1.sleep }),
      retry(f, { ...base, baseDelayMs: 5, sleep: r2.sleep }),
    ]);
    expect(r1.delays).toEqual([10, 20]);
    expect(r2.delays).toEqual([5, 10]);
  });
});
