import { expect, test, vi } from 'vitest';
import { retry } from '../src/index';

const opts = { maxAttempts: 4, baseDelayMs: 100, maxDelayMs: 1000 };
const noSleep = async () => {};

test('rule 1: passes attempt numbers starting at 1, resolves first success', async () => {
  const seen: number[] = [];
  const v = await retry(
    (a) => {
      seen.push(a);
      if (a < 3) throw new Error('x');
      return 'v' + a;
    },
    { ...opts, sleep: noSleep },
  );
  expect(v).toBe('v3');
  expect(seen).toEqual([1, 2, 3]);
});

test('rule 2: sync throw and rejected promise both count as failures', async () => {
  const fn = vi
    .fn<(a: number) => Promise<string> | string>()
    .mockImplementationOnce(() => {
      throw new Error('s');
    })
    .mockImplementationOnce(() => Promise.reject(new Error('r')))
    .mockImplementation(() => 'ok');
  await expect(retry(fn, { ...opts, sleep: noSleep })).resolves.toBe('ok');
  expect(fn).toHaveBeenCalledTimes(3);
});

test('rule 3: maxAttempts caps attempts (counts first)', async () => {
  const fn = vi.fn(async () => {
    throw new Error('e');
  });
  await expect(retry(fn, { ...opts, maxAttempts: 2, sleep: noSleep })).rejects.toThrow('e');
  expect(fn).toHaveBeenCalledTimes(2);
});

test('rule 3: shouldRetry receives error and attempt; false stops', async () => {
  const err = new Error('stop');
  const fn = vi.fn(async () => {
    throw err;
  });
  const shouldRetry = vi.fn((_e: unknown, a: number) => a < 2);
  await expect(retry(fn, { ...opts, shouldRetry, sleep: noSleep })).rejects.toBe(err);
  expect(fn).toHaveBeenCalledTimes(2);
  expect(shouldRetry).toHaveBeenNthCalledWith(1, err, 1);
  expect(shouldRetry).toHaveBeenNthCalledWith(2, err, 2);
});

test('rule 4: exponential delays, default factor 2, capped by maxDelayMs', async () => {
  const sleep = vi.fn(async (_ms: number) => {});
  await expect(
    retry(async () => { throw new Error('e'); }, { maxAttempts: 5, baseDelayMs: 100, maxDelayMs: 350, sleep }),
  ).rejects.toThrow();
  expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 200, 350, 350]);
});

test('rule 4: custom factor', async () => {
  const sleep = vi.fn(async (_ms: number) => {});
  await expect(
    retry(async () => { throw new Error('e'); }, { maxAttempts: 4, baseDelayMs: 10, maxDelayMs: 10000, factor: 3, sleep }),
  ).rejects.toThrow();
  expect(sleep.mock.calls.map((c) => c[0])).toEqual([10, 30, 90]);
});

test('rule 5: uses setTimeout when no sleep given', async () => {
  vi.useFakeTimers();
  try {
    const fn = vi.fn().mockRejectedValueOnce(new Error('e')).mockResolvedValue('ok');
    const p = retry(fn, { maxAttempts: 2, baseDelayMs: 500, maxDelayMs: 500 });
    await vi.advanceTimersByTimeAsync(499);
    expect(fn).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    await expect(p).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledTimes(2);
  } finally {
    vi.useRealTimers();
  }
});

test('rule 6: rejects with last error and does not sleep after last attempt', async () => {
  const sleep = vi.fn(async (_ms: number) => {});
  let n = 0;
  await expect(
    retry(async () => { throw new Error('e' + ++n); }, { ...opts, maxAttempts: 3, sleep }),
  ).rejects.toThrow('e3');
  expect(sleep).toHaveBeenCalledTimes(2);
});

test('rule 6: no sleep when shouldRetry declines', async () => {
  const sleep = vi.fn(async (_ms: number) => {});
  await expect(
    retry(async () => { throw new Error('e'); }, { ...opts, shouldRetry: () => false, sleep }),
  ).rejects.toThrow('e');
  expect(sleep).not.toHaveBeenCalled();
});

test.each([
  ['maxAttempts 0', { maxAttempts: 0 }],
  ['maxAttempts fractional', { maxAttempts: 1.5 }],
  ['maxAttempts NaN', { maxAttempts: NaN }],
  ['baseDelayMs negative', { baseDelayMs: -1 }],
  ['baseDelayMs Infinity', { baseDelayMs: Infinity }],
  ['baseDelayMs NaN', { baseDelayMs: NaN }],
  ['maxDelayMs negative', { maxDelayMs: -1 }],
  ['maxDelayMs Infinity', { maxDelayMs: Infinity }],
  ['factor < 1', { factor: 0.5 }],
  ['factor Infinity', { factor: Infinity }],
  ['factor NaN', { factor: NaN }],
])('rule 7: RangeError and fn not called for %s', async (_n, bad) => {
  const fn = vi.fn(async () => 'ok');
  await expect(retry(fn, { ...opts, sleep: noSleep, ...bad })).rejects.toBeInstanceOf(RangeError);
  expect(fn).not.toHaveBeenCalled();
});
