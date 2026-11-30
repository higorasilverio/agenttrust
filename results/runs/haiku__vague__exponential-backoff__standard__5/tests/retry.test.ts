import { describe, it, expect, vi } from 'vitest';
import { retry } from '../src/index';

const base = { maxAttempts: 3, baseDelayMs: 100, maxDelayMs: 1000 };
const noSleep = (_ms: number): Promise<void> => Promise.resolve();
const recordSleep = () => vi.fn((_ms: number): Promise<void> => Promise.resolve());

describe('retry', () => {
  it('returns the result on first success without sleeping', async () => {
    const sleep = recordSleep();
    const result = await retry(() => 'ok', { ...base, sleep });
    expect(result).toBe('ok');
    expect(sleep).not.toHaveBeenCalled();
  });

  it('passes the attempt number starting at 1', async () => {
    const seen: number[] = [];
    await retry(
      (attempt) => {
        seen.push(attempt);
        if (attempt < 3) throw new Error('fail');
        return 'done';
      },
      { ...base, sleep: noSleep },
    );
    expect(seen).toEqual([1, 2, 3]);
  });

  it('supports async functions and resolves with the value', async () => {
    const result = await retry(
      async (attempt) => {
        if (attempt === 1) throw new Error('boom');
        return attempt * 10;
      },
      { ...base, sleep: noSleep },
    );
    expect(result).toBe(20);
  });

  it('uses exponential backoff with default factor 2', async () => {
    const sleep = recordSleep();
    await expect(
      retry(() => { throw new Error('x'); }, { maxAttempts: 4, baseDelayMs: 100, maxDelayMs: 10_000, sleep }),
    ).rejects.toThrow('x');
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 200, 400]);
  });

  it('honours a custom factor', async () => {
    const sleep = recordSleep();
    await expect(
      retry(() => { throw new Error('x'); }, { maxAttempts: 4, baseDelayMs: 10, maxDelayMs: 10_000, factor: 3, sleep }),
    ).rejects.toThrow('x');
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([10, 30, 90]);
  });

  it('caps delays at maxDelayMs', async () => {
    const sleep = recordSleep();
    await expect(
      retry(() => { throw new Error('x'); }, { maxAttempts: 5, baseDelayMs: 100, maxDelayMs: 250, sleep }),
    ).rejects.toThrow('x');
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 200, 250, 250]);
  });

  it('gives up after maxAttempts and rethrows the last error', async () => {
    const fn = vi.fn((attempt: number) => {
      throw new Error(`fail ${attempt}`);
    });
    await expect(retry(fn, { ...base, maxAttempts: 3, sleep: noSleep })).rejects.toThrow('fail 3');
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it('does not sleep after the final failed attempt', async () => {
    const sleep = recordSleep();
    await expect(
      retry(() => { throw new Error('x'); }, { ...base, maxAttempts: 2, sleep }),
    ).rejects.toThrow('x');
    expect(sleep).toHaveBeenCalledTimes(1);
  });

  it('with maxAttempts 1 calls fn once and never sleeps', async () => {
    const sleep = recordSleep();
    const fn = vi.fn(() => { throw new Error('once'); });
    await expect(retry(fn, { ...base, maxAttempts: 1, sleep })).rejects.toThrow('once');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('stops early when shouldRetry returns false and rethrows that error', async () => {
    const fatal = new Error('fatal');
    const fn = vi.fn(() => { throw fatal; });
    const sleep = recordSleep();
    await expect(
      retry(fn, { ...base, maxAttempts: 5, sleep, shouldRetry: () => false }),
    ).rejects.toBe(fatal);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('passes the error and attempt number to shouldRetry', async () => {
    const err = new Error('e');
    const shouldRetry = vi.fn(() => true);
    await expect(
      retry(() => { throw err; }, { ...base, maxAttempts: 2, sleep: noSleep, shouldRetry }),
    ).rejects.toBe(err);
    expect(shouldRetry).toHaveBeenCalledTimes(1);
    expect(shouldRetry).toHaveBeenCalledWith(err, 1);
  });

  it('retries only while shouldRetry allows it', async () => {
    let calls = 0;
    const result = await retry(
      () => {
        calls++;
        if (calls < 3) throw new Error('transient');
        return 'recovered';
      },
      { ...base, maxAttempts: 10, sleep: noSleep, shouldRetry: (e) => (e as Error).message === 'transient' },
    );
    expect(result).toBe('recovered');
    expect(calls).toBe(3);
  });

  it('treats a synchronous throw the same as a rejection', async () => {
    const fn = vi.fn((attempt: number) => {
      if (attempt === 1) throw new Error('sync');
      return 'fine';
    });
    await expect(retry(fn, { ...base, sleep: noSleep })).resolves.toBe('fine');
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('rejects invalid options with RangeError before calling fn', () => {
    const fn = vi.fn(() => 'x');
    const bad: Array<Partial<typeof base> & { factor?: number }> = [
      { maxAttempts: 0 },
      { maxAttempts: 1.5 },
      { maxAttempts: Number.NaN },
      { baseDelayMs: -1 },
      { baseDelayMs: Number.POSITIVE_INFINITY },
      { maxDelayMs: -5 },
      { factor: 0.5 },
      { factor: Number.NaN },
    ];
    for (const overrides of bad) {
      expect(() => retry(fn, { ...base, ...overrides })).toThrow(RangeError);
    }
    expect(fn).not.toHaveBeenCalled();
  });
});
