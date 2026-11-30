import { expect, test, vi } from 'vitest';
import { retry, type RetryOptions } from '../src/index';

const base = { maxAttempts: 4, baseDelayMs: 10, maxDelayMs: 100 };
const failing = () =>
  vi.fn(async (_a: number): Promise<never> => {
    throw new Error('down');
  });
const noSleep = async () => {};

test('fn receives attempt numbers starting at 1', async () => {
  const fn = failing();
  await retry(fn, { ...base, sleep: noSleep }).catch(() => {});
  expect(fn.mock.calls.map((c) => c[0])).toEqual([1, 2, 3, 4]);
});

test('sync fn is supported', async () => {
  await expect(retry(() => 5, base)).resolves.toBe(5);
});

test('delay starts at base and multiplies by default factor 2', async () => {
  const sleep = vi.fn(async (_ms: number) => {});
  await retry(failing(), { ...base, sleep }).catch(() => {});
  expect(sleep.mock.calls.map((c) => c[0])).toEqual([10, 20, 40]);
});

test('custom factor is used', async () => {
  const sleep = vi.fn(async (_ms: number) => {});
  await retry(failing(), { ...base, factor: 3, sleep }).catch(() => {});
  expect(sleep.mock.calls.map((c) => c[0])).toEqual([10, 30, 90]);
});

test('delay is capped at maxDelayMs', async () => {
  const sleep = vi.fn(async (_ms: number) => {});
  await retry(failing(), { maxAttempts: 6, baseDelayMs: 10, maxDelayMs: 25, sleep }).catch(() => {});
  expect(sleep.mock.calls.map((c) => c[0])).toEqual([10, 20, 25, 25, 25]);
});

test('base delay above max is capped on first wait', async () => {
  const sleep = vi.fn(async (_ms: number) => {});
  await retry(failing(), { maxAttempts: 2, baseDelayMs: 50, maxDelayMs: 20, sleep }).catch(() => {});
  expect(sleep).toHaveBeenCalledWith(20);
});

test('no sleep after the final attempt; maxAttempts 1 runs once', async () => {
  const sleep = vi.fn(async (_ms: number) => {});
  const fn = failing();
  await expect(retry(fn, { ...base, maxAttempts: 1, sleep })).rejects.toThrow('down');
  expect(fn).toHaveBeenCalledTimes(1);
  expect(sleep).not.toHaveBeenCalled();
});

test('rejects with the last error', async () => {
  let n = 0;
  const fn = async () => {
    throw new Error(`e${++n}`);
  };
  await expect(retry(fn, { ...base, maxAttempts: 3, sleep: noSleep })).rejects.toThrow('e3');
});

test('shouldRetry false stops immediately with that error', async () => {
  const fn = failing();
  const shouldRetry = vi.fn((_e: unknown, _a: number) => false);
  await expect(retry(fn, { ...base, shouldRetry, sleep: noSleep })).rejects.toThrow('down');
  expect(fn).toHaveBeenCalledTimes(1);
  expect(shouldRetry).toHaveBeenCalledWith(expect.any(Error), 1);
});

test('shouldRetry receives the attempt number and can stop later', async () => {
  const fn = failing();
  await expect(retry(fn, { ...base, shouldRetry: (_e, a) => a < 2, sleep: noSleep })).rejects.toThrow('down');
  expect(fn).toHaveBeenCalledTimes(2);
});

test('default sleep uses setTimeout', async () => {
  vi.useFakeTimers();
  try {
    const fn = vi
      .fn<(a: number) => Promise<string>>()
      .mockRejectedValueOnce(new Error('x'))
      .mockResolvedValue('ok');
    const p = retry(fn, { maxAttempts: 2, baseDelayMs: 1000, maxDelayMs: 1000 });
    await vi.advanceTimersByTimeAsync(999);
    expect(fn).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    await expect(p).resolves.toBe('ok');
  } finally {
    vi.useRealTimers();
  }
});

test.each<[string, Partial<RetryOptions>]>([
  ['maxAttempts 0', { maxAttempts: 0 }],
  ['maxAttempts negative', { maxAttempts: -1 }],
  ['maxAttempts fractional', { maxAttempts: 1.5 }],
  ['maxAttempts NaN', { maxAttempts: NaN }],
  ['baseDelayMs negative', { baseDelayMs: -1 }],
  ['baseDelayMs NaN', { baseDelayMs: NaN }],
  ['maxDelayMs negative', { maxDelayMs: -1 }],
  ['maxDelayMs Infinity', { maxDelayMs: Infinity }],
  ['factor below 1', { factor: 0.5 }],
  ['factor NaN', { factor: NaN }],
])('invalid options reject with RangeError before any work: %s', async (_n, bad) => {
  const fn = vi.fn(async () => 'x');
  const sleep = vi.fn(async (_ms: number) => {});
  await expect(retry(fn, { ...base, ...bad, sleep })).rejects.toBeInstanceOf(RangeError);
  expect(fn).not.toHaveBeenCalled();
  expect(sleep).not.toHaveBeenCalled();
});
