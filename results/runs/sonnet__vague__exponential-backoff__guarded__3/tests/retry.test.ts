import { expect, test, vi } from 'vitest';
import { retry } from '../src/index';

const opts = { maxAttempts: 4, baseDelayMs: 10, maxDelayMs: 100 };
const failing = () =>
  vi.fn(async (n: number): Promise<never> => {
    throw new Error('e' + n);
  });

test('backoff: starts at base, multiplies by default factor 2', async () => {
  const sleep = vi.fn(async (_ms: number) => {});
  await expect(retry(failing(), { ...opts, sleep })).rejects.toThrow();
  expect(sleep.mock.calls.map((c) => c[0])).toEqual([10, 20, 40]);
});

test('backoff: custom factor', async () => {
  const sleep = vi.fn(async (_ms: number) => {});
  await expect(retry(failing(), { ...opts, factor: 3, sleep })).rejects.toThrow();
  expect(sleep.mock.calls.map((c) => c[0])).toEqual([10, 30, 90]);
});

test('backoff: capped at maxDelayMs', async () => {
  const sleep = vi.fn(async (_ms: number) => {});
  await expect(retry(failing(), { maxAttempts: 5, baseDelayMs: 10, maxDelayMs: 25, sleep })).rejects.toThrow();
  expect(sleep.mock.calls.map((c) => c[0])).toEqual([10, 20, 25, 25]);
});

test('fn receives attempt number starting at 1', async () => {
  const fn = failing();
  await expect(retry(fn, { ...opts, sleep: async () => {} })).rejects.toThrow();
  expect(fn.mock.calls.map((c) => c[0])).toEqual([1, 2, 3, 4]);
});

test('accepts synchronous fn', async () => {
  await expect(retry(() => 5, opts)).resolves.toBe(5);
});

test('gives up after maxAttempts with the last error, no sleep after last', async () => {
  const sleep = vi.fn(async (_ms: number) => {});
  await expect(retry(failing(), { ...opts, sleep })).rejects.toThrow('e4');
  expect(sleep).toHaveBeenCalledTimes(3);
});

test('shouldRetry false stops immediately and returns that error', async () => {
  const fn = failing();
  const shouldRetry = vi.fn((_e: unknown, attempt: number) => attempt < 2);
  const sleep = vi.fn(async (_ms: number) => {});
  await expect(retry(fn, { ...opts, shouldRetry, sleep })).rejects.toThrow('e2');
  expect(fn).toHaveBeenCalledTimes(2);
  expect(shouldRetry.mock.calls.map((c) => c[1])).toEqual([1, 2]);
});

test('default sleep uses setTimeout', async () => {
  vi.useFakeTimers();
  try {
    const fn = vi.fn<() => Promise<string>>().mockRejectedValueOnce(new Error('x')).mockResolvedValue('ok');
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
  ['negative maxDelayMs', { maxDelayMs: -1 }],
  ['infinite maxDelayMs', { maxDelayMs: Infinity }],
  ['factor 0.5', { factor: 0.5 }],
  ['factor NaN', { factor: NaN }],
])('RangeError before any work: %s', async (_name, bad) => {
  const fn = vi.fn(async () => 1);
  const sleep = vi.fn(async (_ms: number) => {});
  await expect(retry(fn, { ...opts, ...bad, sleep })).rejects.toBeInstanceOf(RangeError);
  expect(fn).not.toHaveBeenCalled();
  expect(sleep).not.toHaveBeenCalled();
});
