import { describe, it, expect, vi } from 'vitest';
import { retry } from '../src/index';

const base = { maxAttempts: 3, baseDelayMs: 100, maxDelayMs: 10000 };
const noSleep = () => vi.fn(async (_ms: number) => {});

describe('rule 1: success', () => {
  it('resolves with first success, attempt starts at 1', async () => {
    const fn = vi.fn(async (a: number) => `ok${a}`);
    await expect(retry(fn, { ...base, sleep: noSleep() })).resolves.toBe('ok1');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenCalledWith(1);
  });
  it('accepts sync return values', async () => {
    await expect(retry(() => 5, { ...base, sleep: noSleep() })).resolves.toBe(5);
  });
});

describe('rules 2, 3, 6: failure and retry decisions', () => {
  it('retries after a rejection and passes increasing attempt numbers', async () => {
    const fn = vi.fn(async (a: number) => {
      if (a < 3) throw new Error('e' + a);
      return 'done';
    });
    await expect(retry(fn, { ...base, sleep: noSleep() })).resolves.toBe('done');
    expect(fn.mock.calls.map((c) => c[0])).toEqual([1, 2, 3]);
  });
  it('treats a synchronous throw as a failure', async () => {
    const fn = vi.fn((a: number) => {
      if (a === 1) throw new Error('sync');
      return 'ok';
    });
    await expect(retry(fn, { ...base, sleep: noSleep() })).resolves.toBe('ok');
  });
  it('rejects with the last error after maxAttempts', async () => {
    const fn = vi.fn(async (a: number) => {
      throw new Error('e' + a);
    });
    await expect(retry(fn, { ...base, sleep: noSleep() })).rejects.toThrow('e3');
    expect(fn).toHaveBeenCalledTimes(3);
  });
  it('maxAttempts 1 never retries', async () => {
    const fn = vi.fn(async () => {
      throw new Error('x');
    });
    await expect(retry(fn, { ...base, maxAttempts: 1, sleep: noSleep() })).rejects.toThrow('x');
    expect(fn).toHaveBeenCalledTimes(1);
  });
  it('stops when shouldRetry returns false, passing error and attempt', async () => {
    const err = new Error('fatal');
    const fn = vi.fn(async () => {
      throw err;
    });
    const shouldRetry = vi.fn((_e: unknown, _a: number) => false);
    await expect(retry(fn, { ...base, shouldRetry, sleep: noSleep() })).rejects.toBe(err);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(shouldRetry).toHaveBeenCalledWith(err, 1);
  });
  it('shouldRetry controls per attempt', async () => {
    const fn = vi.fn(async (a: number) => {
      throw new Error('e' + a);
    });
    const shouldRetry = (_e: unknown, a: number) => a < 2;
    await expect(retry(fn, { ...base, maxAttempts: 5, shouldRetry, sleep: noSleep() })).rejects.toThrow('e2');
  });
  it('does not call shouldRetry or wait after the last attempt', async () => {
    const sleep = noSleep();
    const shouldRetry = vi.fn((_e: unknown, _a: number) => true);
    await expect(
      retry(
        async () => {
          throw new Error('x');
        },
        { ...base, maxAttempts: 2, shouldRetry, sleep },
      ),
    ).rejects.toThrow('x');
    expect(sleep).toHaveBeenCalledTimes(1);
    expect(shouldRetry).toHaveBeenCalledTimes(1);
  });
});
