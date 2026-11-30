import { describe, it, expect, vi } from 'vitest';
import { retry } from '../src/index';

const base = { maxAttempts: 3, baseDelayMs: 100, maxDelayMs: 10000 };
const fakeSleep = () => {
  const calls: number[] = [];
  return { calls, sleep: async (ms: number) => { calls.push(ms); } };
};

describe('rule 1: success', () => {
  it('resolves with first success, attempt starts at 1', async () => {
    const fn = vi.fn(async (a: number) => `ok${a}`);
    await expect(retry(fn, base)).resolves.toBe('ok1');
    expect(fn).toHaveBeenCalledTimes(1);
  });
  it('accepts sync return values', async () => {
    await expect(retry(() => 5, base)).resolves.toBe(5);
  });
  it('resolves with first later success', async () => {
    const s = fakeSleep();
    const fn = vi.fn(async (a: number) => { if (a < 3) throw new Error('x' + a); return a; });
    await expect(retry(fn, { ...base, sleep: s.sleep })).resolves.toBe(3);
  });
});

describe('rules 2 and 6: failure', () => {
  it('rejects with last error after maxAttempts, async', async () => {
    const s = fakeSleep();
    const fn = vi.fn(async (a: number) => { throw new Error('e' + a); });
    await expect(retry(fn, { ...base, sleep: s.sleep })).rejects.toThrow('e3');
    expect(fn).toHaveBeenCalledTimes(3);
  });
  it('treats sync throws as failures', async () => {
    const s = fakeSleep();
    const fn = vi.fn((a: number): number => { throw new Error('s' + a); });
    await expect(retry(fn, { ...base, sleep: s.sleep })).rejects.toThrow('s3');
    expect(fn).toHaveBeenCalledTimes(3);
  });
  it('does not wait after the last attempt', async () => {
    const s = fakeSleep();
    await expect(retry(() => { throw new Error('x'); }, { ...base, sleep: s.sleep })).rejects.toThrow();
    expect(s.calls).toHaveLength(2);
  });
  it('maxAttempts 1 never sleeps', async () => {
    const s = fakeSleep();
    await expect(retry(() => { throw new Error('x'); }, { ...base, maxAttempts: 1, sleep: s.sleep })).rejects.toThrow('x');
    expect(s.calls).toEqual([]);
  });
});

describe('rule 3: shouldRetry', () => {
  it('stops when shouldRetry returns false, rejecting with that error', async () => {
    const s = fakeSleep();
    const fn = vi.fn(async (a: number) => { throw new Error('e' + a); });
    const shouldRetry = vi.fn((_e: unknown, a: number) => a < 2);
    await expect(retry(fn, { ...base, maxAttempts: 5, shouldRetry, sleep: s.sleep })).rejects.toThrow('e2');
    expect(fn).toHaveBeenCalledTimes(2);
    expect(shouldRetry.mock.calls.map((c) => c[1])).toEqual([1, 2]);
    expect((shouldRetry.mock.calls[0][0] as Error).message).toBe('e1');
  });
  it('does not call shouldRetry after the last allowed attempt', async () => {
    const s = fakeSleep();
    const shouldRetry = vi.fn(() => true);
    await expect(retry(() => { throw new Error('x'); }, { ...base, maxAttempts: 2, shouldRetry, sleep: s.sleep })).rejects.toThrow();
    expect(shouldRetry).toHaveBeenCalledTimes(1);
  });
});

describe('rule 7: validation', () => {
  const bad: [string, object][] = [
    ['maxAttempts 0', { maxAttempts: 0 }],
    ['maxAttempts negative', { maxAttempts: -1 }],
    ['maxAttempts fractional', { maxAttempts: 1.5 }],
    ['maxAttempts NaN', { maxAttempts: NaN }],
    ['maxAttempts Infinity', { maxAttempts: Infinity }],
    ['baseDelayMs negative', { baseDelayMs: -1 }],
    ['baseDelayMs NaN', { baseDelayMs: NaN }],
    ['baseDelayMs Infinity', { baseDelayMs: Infinity }],
    ['maxDelayMs negative', { maxDelayMs: -1 }],
    ['maxDelayMs NaN', { maxDelayMs: NaN }],
    ['maxDelayMs Infinity', { maxDelayMs: Infinity }],
    ['factor below 1', { factor: 0.5 }],
    ['factor NaN', { factor: NaN }],
    ['factor Infinity', { factor: Infinity }],
  ];
  it.each(bad)('rejects with RangeError and never calls fn: %s', async (_name, override) => {
    const fn = vi.fn(async () => 1);
    const p = retry(fn, { ...base, ...override });
    await expect(p).rejects.toBeInstanceOf(RangeError);
    expect(fn).not.toHaveBeenCalled();
  });
  it('accepts boundary values', async () => {
    await expect(retry(() => 1, { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0, factor: 1 })).resolves.toBe(1);
  });
});

describe('rules 4 and 5: delays', () => {
  const fail = () => { throw new Error('x'); };
  it('doubles by default: 100, 200, 400', async () => {
    const s = fakeSleep();
    await expect(retry(fail, { ...base, maxAttempts: 4, sleep: s.sleep })).rejects.toThrow();
    expect(s.calls).toEqual([100, 200, 400]);
  });
  it('uses custom factor', async () => {
    const s = fakeSleep();
    await expect(retry(fail, { ...base, maxAttempts: 4, factor: 3, sleep: s.sleep })).rejects.toThrow();
    expect(s.calls).toEqual([100, 300, 900]);
  });
  it('caps at maxDelayMs', async () => {
    const s = fakeSleep();
    await expect(retry(fail, { ...base, maxAttempts: 5, maxDelayMs: 250, sleep: s.sleep })).rejects.toThrow();
    expect(s.calls).toEqual([100, 200, 250, 250]);
  });
  it('waits for sleep to resolve before next attempt', async () => {
    const order: string[] = [];
    const sleep = async () => { order.push('sleep'); };
    await retry((a) => { order.push('call' + a); if (a < 2) throw new Error('x'); }, { ...base, sleep });
    expect(order).toEqual(['call1', 'sleep', 'call2']);
  });
  it('uses setTimeout when no sleep given', async () => {
    vi.useFakeTimers();
    try {
      const fn = vi.fn((a: number) => { if (a < 2) throw new Error('x'); return 'done'; });
      const p = retry(fn, base);
      await vi.advanceTimersByTimeAsync(99);
      expect(fn).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(1);
      await expect(p).resolves.toBe('done');
      expect(fn).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });
});
