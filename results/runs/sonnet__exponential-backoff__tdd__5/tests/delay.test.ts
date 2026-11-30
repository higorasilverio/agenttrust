import { describe, it, expect, vi, afterEach } from 'vitest';
import { retry } from '../src/index';

const fail = async () => {
  throw new Error('x');
};

async function delays(opts: { maxAttempts: number; baseDelayMs: number; maxDelayMs: number; factor?: number }) {
  const sleep = vi.fn(async (_ms: number) => {});
  await retry(fail, { ...opts, sleep }).catch(() => {});
  return sleep.mock.calls.map((c) => c[0]);
}

describe('rule 4: delay computation', () => {
  it('doubles by default: 100, 200, 400', async () => {
    expect(await delays({ maxAttempts: 4, baseDelayMs: 100, maxDelayMs: 10000 })).toEqual([100, 200, 400]);
  });
  it('uses a custom factor', async () => {
    expect(await delays({ maxAttempts: 4, baseDelayMs: 10, maxDelayMs: 10000, factor: 3 })).toEqual([10, 30, 90]);
  });
  it('caps at maxDelayMs', async () => {
    expect(await delays({ maxAttempts: 5, baseDelayMs: 100, maxDelayMs: 250 })).toEqual([100, 200, 250, 250]);
  });
  it('factor 1 gives constant delay', async () => {
    expect(await delays({ maxAttempts: 3, baseDelayMs: 50, maxDelayMs: 1000, factor: 1 })).toEqual([50, 50]);
  });
});

describe('rule 5: default sleep uses setTimeout', () => {
  afterEach(() => vi.useRealTimers());
  it('waits with setTimeout when no sleep is given', async () => {
    vi.useFakeTimers();
    const fn = vi.fn(async (a: number) => {
      if (a === 1) throw new Error('x');
      return 'ok';
    });
    const p = retry(fn, { maxAttempts: 2, baseDelayMs: 100, maxDelayMs: 1000 });
    await vi.advanceTimersByTimeAsync(99);
    expect(fn).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    await expect(p).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledTimes(2);
  });
});
