import { describe, it, expect, vi } from 'vitest';
import { retry } from '../src/index';

const base = { maxAttempts: 5, baseDelayMs: 100, maxDelayMs: 1000 };

describe('retry', () => {
  it('returns the result on first success without sleeping', async () => {
    const sleep = vi.fn(async () => {});
    const fn = vi.fn(async () => 'ok');
    await expect(retry(fn, { ...base, sleep })).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenCalledWith(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('passes the attempt number to fn', async () => {
    const seen: number[] = [];
    const sleep = async () => {};
    await expect(
      retry(async (attempt) => {
        seen.push(attempt);
        if (attempt < 3) throw new Error('fail');
        return attempt;
      }, { ...base, sleep }),
    ).resolves.toBe(3);
    expect(seen).toEqual([1, 2, 3]);
  });

  it('applies exponential backoff capped at maxDelayMs', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const fn = vi.fn(async () => {
      throw new Error('boom');
    });
    await expect(
      retry(fn, { maxAttempts: 6, baseDelayMs: 100, maxDelayMs: 500, sleep }),
    ).rejects.toThrow('boom');
    // delays: 100, 200, 400, 500 (capped), 500 (capped); no sleep after the last attempt
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 200, 400, 500, 500]);
    expect(fn).toHaveBeenCalledTimes(6);
  });

  it('uses the default factor of 2 and a custom factor when given', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const fail = async () => {
      throw new Error('x');
    };
    await expect(retry(fail, { ...base, maxAttempts: 3, sleep })).rejects.toThrow('x');
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 200]);

    sleep.mockClear();
    await expect(
      retry(fail, { ...base, maxAttempts: 3, factor: 3, sleep }),
    ).rejects.toThrow('x');
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 300]);
  });

  it('gives up after maxAttempts and rethrows the last error', async () => {
    const sleep = async () => {};
    let n = 0;
    const fn = async () => {
      n++;
      throw new Error(`err ${n}`);
    };
    await expect(retry(fn, { ...base, maxAttempts: 3, sleep })).rejects.toThrow('err 3');
    expect(n).toBe(3);
  });

  it('stops immediately when shouldRetry returns false', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const fatal = new Error('fatal');
    const fn = vi.fn(async () => {
      throw fatal;
    });
    const shouldRetry = vi.fn(() => false);
    await expect(retry(fn, { ...base, sleep, shouldRetry })).rejects.toBe(fatal);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
    expect(shouldRetry).toHaveBeenCalledWith(fatal, 1);
  });

  it('passes the error and failing attempt number to shouldRetry', async () => {
    const sleep = async () => {};
    const errors = [new Error('a'), new Error('b')];
    const shouldRetry = vi.fn(() => true);
    let i = 0;
    await expect(
      retry(async () => {
        throw errors[i++];
      }, { ...base, maxAttempts: 2, sleep, shouldRetry }),
    ).rejects.toBe(errors[1]);
    expect(shouldRetry.mock.calls).toEqual([[errors[0], 1]]);
  });

  it('retries when fn throws synchronously and supports sync return values', async () => {
    const sleep = async () => {};
    let n = 0;
    const result = await retry(
      (attempt) => {
        n++;
        if (attempt === 1) throw new Error('sync');
        return 42;
      },
      { ...base, sleep },
    );
    expect(result).toBe(42);
    expect(n).toBe(2);
  });

  it('with maxAttempts 1 calls fn once and does not sleep', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const fn = vi.fn(async () => {
      throw new Error('once');
    });
    await expect(retry(fn, { ...base, maxAttempts: 1, sleep })).rejects.toThrow('once');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  describe('option validation', () => {
    const fn = vi.fn(async () => 'never');

    it.each([
      ['maxAttempts 0', { maxAttempts: 0 }],
      ['maxAttempts negative', { maxAttempts: -1 }],
      ['maxAttempts fractional', { maxAttempts: 1.5 }],
      ['maxAttempts NaN', { maxAttempts: NaN }],
      ['baseDelayMs negative', { baseDelayMs: -1 }],
      ['baseDelayMs Infinity', { baseDelayMs: Infinity }],
      ['maxDelayMs negative', { maxDelayMs: -1 }],
      ['maxDelayMs NaN', { maxDelayMs: NaN }],
      ['factor below 1', { factor: 0.5 }],
      ['factor NaN', { factor: NaN }],
    ])('throws RangeError synchronously for %s without calling fn', (_name, override) => {
      fn.mockClear();
      expect(() => retry(fn, { ...base, ...override })).toThrow(RangeError);
      expect(fn).not.toHaveBeenCalled();
    });
  });
});
