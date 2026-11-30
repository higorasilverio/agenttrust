import { expect, test, vi } from 'vitest';
import { retry } from '../src/index';

const opts = { maxAttempts: 5, baseDelayMs: 10, maxDelayMs: 100 };
const noSleep = async () => {};
const failing = () =>
  vi.fn(async (_a: number): Promise<never> => {
    throw new Error('down');
  });

test('fn receives attempt numbers starting at 1', async () => {
  const seen: number[] = [];
  await retry(
    (a) => {
      seen.push(a);
      if (a < 3) throw new Error('x');
      return 'ok';
    },
    { ...opts, sleep: noSleep },
  );
  expect(seen).toEqual([1, 2, 3]);
});

test('accepts synchronous fn', async () => {
  await expect(retry(() => 7, opts)).resolves.toBe(7);
});

test('delay starts at base, multiplies by default factor 2, no sleep after last attempt', async () => {
  const sleep = vi.fn(async (_ms: number) => {});
  await expect(retry(failing(), { ...opts, maxAttempts: 4, sleep })).rejects.toThrow('down');
  expect(sleep.mock.calls.map((c) => c[0])).toEqual([10, 20, 40]);
});

test('custom factor is used', async () => {
  const sleep = vi.fn(async (_ms: number) => {});
  await expect(retry(failing(), { ...opts, maxAttempts: 4, factor: 3, sleep })).rejects.toThrow();
  expect(sleep.mock.calls.map((c) => c[0])).toEqual([10, 30, 90]);
});

test('delay is capped at maxDelayMs', async () => {
  const sleep = vi.fn(async (_ms: number) => {});
  await expect(retry(failing(), { ...opts, maxAttempts: 6, maxDelayMs: 25, sleep })).rejects.toThrow();
  expect(sleep.mock.calls.map((c) => c[0])).toEqual([10, 20, 25, 25, 25]);
});

test('gives up after maxAttempts and rejects with the last error', async () => {
  let n = 0;
  const fn = vi.fn(async () => {
    throw new Error(`e${++n}`);
  });
  await expect(retry(fn, { ...opts, maxAttempts: 3, sleep: noSleep })).rejects.toThrow('e3');
  expect(fn).toHaveBeenCalledTimes(3);
});

test('maxAttempts 1 means no retry and no sleep', async () => {
  const sleep = vi.fn(async (_ms: number) => {});
  const fn = failing();
  await expect(retry(fn, { ...opts, maxAttempts: 1, sleep })).rejects.toThrow('down');
  expect(fn).toHaveBeenCalledTimes(1);
  expect(sleep).not.toHaveBeenCalled();
});

test('shouldRetry false stops immediately with that error; receives error and attempt', async () => {
  const fn = failing();
  const shouldRetry = vi.fn((_e: unknown, a: number) => a < 2);
  await expect(retry(fn, { ...opts, shouldRetry, sleep: noSleep })).rejects.toThrow('down');
  expect(fn).toHaveBeenCalledTimes(2);
  expect(shouldRetry.mock.calls.map((c) => c[1])).toEqual([1, 2]);
  expect(shouldRetry.mock.calls[0][0]).toBeInstanceOf(Error);
});

test('default sleep uses setTimeout', async () => {
  vi.useFakeTimers();
  try {
    const fn = vi.fn().mockRejectedValueOnce(new Error('x')).mockResolvedValue('ok');
    const p = retry(fn, opts);
    await vi.advanceTimersByTimeAsync(9);
    expect(fn).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    await expect(p).resolves.toBe('ok');
  } finally {
    vi.useRealTimers();
  }
});

test.each([
  ['maxAttempts 0', { maxAttempts: 0 }],
  ['maxAttempts fraction', { maxAttempts: 1.5 }],
  ['maxAttempts NaN', { maxAttempts: NaN }],
  ['negative baseDelayMs', { baseDelayMs: -1 }],
  ['NaN baseDelayMs', { baseDelayMs: NaN }],
  ['negative maxDelayMs', { maxDelayMs: -1 }],
  ['factor below 1', { factor: 0.5 }],
  ['factor NaN', { factor: NaN }],
])('invalid options (%s) reject with RangeError before calling fn', async (_n, bad) => {
  const fn = vi.fn(async () => 'ok');
  await expect(retry(fn, { ...opts, ...bad })).rejects.toBeInstanceOf(RangeError);
  expect(fn).not.toHaveBeenCalled();
});
