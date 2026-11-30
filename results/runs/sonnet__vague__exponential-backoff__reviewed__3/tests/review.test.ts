import { describe, it, expect, vi } from 'vitest';
import { retry } from '../src/index';

const base = { maxAttempts: 5, baseDelayMs: 100, maxDelayMs: 10_000 };
const mkSleep = () => {
  const calls: number[] = [];
  return { calls, sleep: async (ms: number) => { calls.push(ms); } };
};
const failN = (n: number, err: unknown = new Error('x')) => {
  const seen: number[] = [];
  const fn = async (a: number) => { seen.push(a); if (a <= n) throw err; return 'ok'; };
  return { fn, seen };
};

describe('retry', () => {
  it('returns value on first success without sleeping', async () => {
    const s = mkSleep();
    expect(await retry(async () => 42, { ...base, sleep: s.sleep })).toBe(42);
    expect(s.calls).toEqual([]);
  });
  it('supports sync fn', async () => {
    expect(await retry(() => 7, base)).toBe(7);
  });
  it('passes attempt numbers starting at 1', async () => {
    const s = mkSleep(); const { fn, seen } = failN(2);
    expect(await retry(fn, { ...base, sleep: s.sleep })).toBe('ok');
    expect(seen).toEqual([1, 2, 3]);
  });
  it('default factor is 2', async () => {
    const s = mkSleep(); const { fn } = failN(3);
    await retry(fn, { ...base, sleep: s.sleep });
    expect(s.calls).toEqual([100, 200, 400]);
  });
  it('custom factor', async () => {
    const s = mkSleep(); const { fn } = failN(3);
    await retry(fn, { ...base, factor: 3, sleep: s.sleep });
    expect(s.calls).toEqual([100, 300, 900]);
  });
  it('factor 1 gives constant delay', async () => {
    const s = mkSleep(); const { fn } = failN(3);
    await retry(fn, { ...base, factor: 1, sleep: s.sleep });
    expect(s.calls).toEqual([100, 100, 100]);
  });
  it('caps delay at maxDelayMs', async () => {
    const s = mkSleep(); const { fn } = failN(4);
    await retry(fn, { ...base, maxDelayMs: 250, sleep: s.sleep });
    expect(s.calls).toEqual([100, 200, 250, 250]);
  });
  it('caps first delay when baseDelayMs > maxDelayMs', async () => {
    const s = mkSleep(); const { fn } = failN(1);
    await retry(fn, { ...base, baseDelayMs: 500, maxDelayMs: 200, sleep: s.sleep });
    expect(s.calls).toEqual([200]);
  });
  it('never exceeds max with huge factor / many attempts', async () => {
    const s = mkSleep(); const { fn } = failN(499);
    await retry(fn, { maxAttempts: 500, baseDelayMs: 1, maxDelayMs: 1000, factor: 10, sleep: s.sleep });
    expect(s.calls.every((c) => Number.isFinite(c) && c <= 1000)).toBe(true);
    expect(s.calls.length).toBe(499);
  });
  it('maxAttempts is total attempts and last error is thrown', async () => {
    const s = mkSleep(); let n = 0;
    const fn = async () => { n++; throw new Error('e' + n); };
    await expect(retry(fn, { ...base, maxAttempts: 3, sleep: s.sleep })).rejects.toThrow('e3');
    expect(n).toBe(3);
    expect(s.calls.length).toBe(2); // no sleep after final attempt
  });
  it('maxAttempts 1 means no retry', async () => {
    const s = mkSleep(); let n = 0;
    await expect(retry(async () => { n++; throw new Error('a'); }, { ...base, maxAttempts: 1, sleep: s.sleep })).rejects.toThrow('a');
    expect(n).toBe(1);
    expect(s.calls).toEqual([]);
  });
  it('shouldRetry false stops immediately with that error, no sleep', async () => {
    const s = mkSleep(); const err = new Error('fatal'); let n = 0;
    const fn = async () => { n++; throw err; };
    await expect(retry(fn, { ...base, shouldRetry: () => false, sleep: s.sleep })).rejects.toBe(err);
    expect(n).toBe(1);
    expect(s.calls).toEqual([]);
  });
  it('shouldRetry receives error and attempt number', async () => {
    const s = mkSleep(); const err = new Error('q'); const sr = vi.fn(() => true);
    const { fn } = failN(2, err);
    await retry(fn, { ...base, shouldRetry: sr, sleep: s.sleep });
    expect(sr).toHaveBeenNthCalledWith(1, err, 1);
    expect(sr).toHaveBeenNthCalledWith(2, err, 2);
  });
  it('rethrows non-Error values as-is', async () => {
    await expect(retry(async () => { throw 'str'; }, { ...base, maxAttempts: 1 })).rejects.toBe('str');
  });
  it('uses real setTimeout by default', async () => {
    const t = Date.now();
    await retry(failN(1).fn, { maxAttempts: 2, baseDelayMs: 30, maxDelayMs: 30 });
    expect(Date.now() - t).toBeGreaterThanOrEqual(25);
  });
  it('zero delays allowed', async () => {
    const s = mkSleep();
    await retry(failN(1).fn, { maxAttempts: 2, baseDelayMs: 0, maxDelayMs: 0, sleep: s.sleep });
    expect(s.calls).toEqual([0]);
  });
  it('concurrent calls keep independent state', async () => {
    const s1 = mkSleep();
    const s2 = mkSleep();
    await Promise.all([
      retry(failN(2).fn, { ...base, sleep: s1.sleep }),
      retry(failN(1).fn, { ...base, sleep: s2.sleep }),
    ]);
    expect(s1.calls).toEqual([100, 200]);
    expect(s2.calls).toEqual([100]);
  });

  describe('invalid options -> RangeError before any work', () => {
    const bad: [string, any][] = [
      ['maxAttempts 0', { maxAttempts: 0 }],
      ['maxAttempts negative', { maxAttempts: -1 }],
      ['maxAttempts fractional', { maxAttempts: 2.5 }],
      ['maxAttempts NaN', { maxAttempts: NaN }],
      ['maxAttempts Infinity', { maxAttempts: Infinity }],
      ['maxAttempts string', { maxAttempts: '3' }],
      ['maxAttempts undefined', { maxAttempts: undefined }],
      ['baseDelayMs negative', { baseDelayMs: -1 }],
      ['baseDelayMs NaN', { baseDelayMs: NaN }],
      ['baseDelayMs Infinity', { baseDelayMs: Infinity }],
      ['maxDelayMs negative', { maxDelayMs: -1 }],
      ['maxDelayMs NaN', { maxDelayMs: NaN }],
      ['factor NaN', { factor: NaN }],
      ['factor 0', { factor: 0 }],
      ['factor negative', { factor: -2 }],
      ['factor Infinity', { factor: Infinity }],
      ['shouldRetry not a function', { shouldRetry: 'yes' }],
      ['sleep not a function', { sleep: 5 }],
    ];
    for (const [name, patch] of bad) {
      it(name, async () => {
        const fn = vi.fn(async () => 'x');
        let threw: unknown;
        try { await retry(fn, { ...base, ...patch }); } catch (e) { threw = e; }
        expect(threw).toBeInstanceOf(RangeError);
        expect(fn).not.toHaveBeenCalled();
      });
    }
    it('missing options', async () => {
      const fn = vi.fn(async () => 'x');
      await expect(retry(fn, undefined as any)).rejects.toBeInstanceOf(RangeError);
      expect(fn).not.toHaveBeenCalled();
    });
  });
});
