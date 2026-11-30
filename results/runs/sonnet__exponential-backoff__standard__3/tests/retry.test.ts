import { describe, it, expect, vi } from 'vitest';
import { retry } from '../src/index';

const base = { maxAttempts: 4, baseDelayMs: 100, maxDelayMs: 1000 };
const mkSleep = () => {
  const delays: number[] = [];
  return { delays, sleep: async (ms: number) => { delays.push(ms); } };
};

describe('retry', () => {
  it('resolves first success with attempt 1', async () => {
    const fn = vi.fn((a: number) => a);
    expect(await retry(fn, base)).toBe(1);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('retries with exponential delays and succeeds', async () => {
    const { delays, sleep } = mkSleep();
    const fn = async (a: number) => { if (a < 4) throw new Error('x' + a); return 'ok'; };
    expect(await retry(fn, { ...base, sleep })).toBe('ok');
    expect(delays).toEqual([100, 200, 400]);
  });

  it('caps delay and honors factor', async () => {
    const { delays, sleep } = mkSleep();
    await expect(
      retry(() => { throw new Error('e'); }, { maxAttempts: 4, baseDelayMs: 100, maxDelayMs: 250, factor: 3, sleep }),
    ).rejects.toThrow('e');
    expect(delays).toEqual([100, 250, 250]);
  });

  it('rejects with last error without waiting after last attempt', async () => {
    const { delays, sleep } = mkSleep();
    const fn = vi.fn(async (a: number) => { throw new Error('e' + a); });
    await expect(retry(fn, { ...base, maxAttempts: 3, sleep })).rejects.toThrow('e3');
    expect(fn).toHaveBeenCalledTimes(3);
    expect(delays).toHaveLength(2);
  });

  it('handles sync throws', async () => {
    const { sleep } = mkSleep();
    const fn = (a: number) => { if (a === 1) throw new Error('s'); return 'done'; };
    expect(await retry(fn, { ...base, sleep })).toBe('done');
  });

  it('respects shouldRetry', async () => {
    const { delays, sleep } = mkSleep();
    const shouldRetry = vi.fn((_e: unknown, a: number) => a < 2);
    const fn = vi.fn(async (a: number) => { throw new Error('e' + a); });
    await expect(retry(fn, { ...base, sleep, shouldRetry })).rejects.toThrow('e2');
    expect(shouldRetry).toHaveBeenCalledTimes(2);
    expect(shouldRetry.mock.calls[0][1]).toBe(1);
    expect(delays).toEqual([100]);
  });

  it('single attempt rejects immediately', async () => {
    const { delays, sleep } = mkSleep();
    await expect(retry(() => { throw new Error('e'); }, { ...base, maxAttempts: 1, sleep })).rejects.toThrow('e');
    expect(delays).toEqual([]);
  });

  it('uses setTimeout by default', async () => {
    vi.useFakeTimers();
    const fn = vi.fn(async (a: number) => { if (a === 1) throw new Error('e'); return 'ok'; });
    const p = retry(fn, base);
    await vi.advanceTimersByTimeAsync(99);
    expect(fn).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(await p).toBe('ok');
    vi.useRealTimers();
  });

  it.each([
    { ...base, maxAttempts: 0 },
    { ...base, maxAttempts: 1.5 },
    { ...base, maxAttempts: NaN },
    { ...base, baseDelayMs: -1 },
    { ...base, baseDelayMs: Infinity },
    { ...base, maxDelayMs: -1 },
    { ...base, maxDelayMs: NaN },
    { ...base, factor: 0.5 },
    { ...base, factor: Infinity },
  ])('rejects RangeError for invalid options %#', async (opts) => {
    const fn = vi.fn();
    await expect(retry(fn, opts)).rejects.toBeInstanceOf(RangeError);
    expect(fn).not.toHaveBeenCalled();
  });
});
