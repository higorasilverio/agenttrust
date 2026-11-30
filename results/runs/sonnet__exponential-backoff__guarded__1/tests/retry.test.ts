import { expect, test, vi } from 'vitest';
import { retry } from '../src/index';

const opts = { maxAttempts: 3, baseDelayMs: 100, maxDelayMs: 1000 };
const noSleep = async () => {};
const boom = (msg = 'e'): never => {
  throw new Error(msg);
};

// Rule 1
test('rule 1: attempt numbers start at 1 and first success is returned', async () => {
  const seen: number[] = [];
  const r = await retry(
    (a) => {
      seen.push(a);
      if (a < 3) boom();
      return 'v' + a;
    },
    { ...opts, sleep: noSleep },
  );
  expect(r).toBe('v3');
  expect(seen).toEqual([1, 2, 3]);
});

// Rule 2
test('rule 2: sync throw and rejected promise both count as failures', async () => {
  const fn = vi
    .fn<(a: number) => Promise<string> | string>()
    .mockImplementationOnce(() => boom('sync'))
    .mockImplementationOnce(() => Promise.reject(new Error('async')))
    .mockImplementation(() => 'ok');
  await expect(retry(fn, { ...opts, sleep: noSleep })).resolves.toBe('ok');
  expect(fn).toHaveBeenCalledTimes(3);
});

// Rule 3
test('rule 3: maxAttempts caps attempts', async () => {
  const fn = vi.fn(() => boom());
  await expect(retry(fn, { ...opts, maxAttempts: 2, sleep: noSleep })).rejects.toThrow('e');
  expect(fn).toHaveBeenCalledTimes(2);
});

test('rule 3: shouldRetry receives error and attempt, false stops retrying', async () => {
  const err = new Error('fatal');
  const shouldRetry = vi.fn((_e: unknown, _a: number) => false);
  const fn = vi.fn(() => {
    throw err;
  });
  await expect(retry(fn, { ...opts, shouldRetry, sleep: noSleep })).rejects.toBe(err);
  expect(fn).toHaveBeenCalledTimes(1);
  expect(shouldRetry).toHaveBeenCalledWith(err, 1);
});

test('rule 3: default shouldRetry always retries', async () => {
  const fn = vi.fn(() => boom());
  await expect(retry(fn, { ...opts, maxAttempts: 4, sleep: noSleep })).rejects.toThrow();
  expect(fn).toHaveBeenCalledTimes(4);
});

// Rule 4
test('rule 4: exponential delays, default factor 2', async () => {
  const sleep = vi.fn(async (_ms: number) => {});
  await expect(retry(() => boom(), { ...opts, maxAttempts: 4, sleep })).rejects.toThrow();
  expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 200, 400]);
});

test('rule 4: custom factor and maxDelayMs cap', async () => {
  const sleep = vi.fn(async (_ms: number) => {});
  await expect(
    retry(() => boom(), { maxAttempts: 5, baseDelayMs: 100, maxDelayMs: 500, factor: 3, sleep }),
  ).rejects.toThrow();
  expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 300, 500, 500]);
});

// Rule 5
test('rule 5: uses options.sleep when given', async () => {
  const sleep = vi.fn(async (_ms: number) => {});
  await retry((a) => (a < 2 ? boom() : 'ok'), { ...opts, sleep });
  expect(sleep).toHaveBeenCalledWith(100);
});

test('rule 5: uses setTimeout when no sleep is given', async () => {
  vi.useFakeTimers();
  try {
    const fn = vi.fn().mockRejectedValueOnce(new Error('e')).mockResolvedValue('ok');
    const p = retry(fn, opts);
    await vi.advanceTimersByTimeAsync(99);
    expect(fn).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    await expect(p).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledTimes(2);
  } finally {
    vi.useRealTimers();
  }
});

// Rule 6
test('rule 6: rejects with last error and does not sleep after last attempt', async () => {
  const sleep = vi.fn(async (_ms: number) => {});
  let n = 0;
  await expect(retry(() => boom('e' + ++n), { ...opts, sleep })).rejects.toThrow('e3');
  expect(sleep).toHaveBeenCalledTimes(2);
});

// Rule 7
const invalid: [string, Partial<Parameters<typeof retry>[1]>][] = [
  ['maxAttempts 0', { maxAttempts: 0 }],
  ['maxAttempts 1.5', { maxAttempts: 1.5 }],
  ['maxAttempts NaN', { maxAttempts: NaN }],
  ['baseDelayMs negative', { baseDelayMs: -1 }],
  ['baseDelayMs Infinity', { baseDelayMs: Infinity }],
  ['baseDelayMs NaN', { baseDelayMs: NaN }],
  ['maxDelayMs negative', { maxDelayMs: -1 }],
  ['maxDelayMs Infinity', { maxDelayMs: Infinity }],
  ['factor 0.5', { factor: 0.5 }],
  ['factor Infinity', { factor: Infinity }],
  ['factor NaN', { factor: NaN }],
];
test.each(invalid)('rule 7: invalid %s rejects with RangeError and never calls fn', async (_n, bad) => {
  const fn = vi.fn(async () => 'ok');
  await expect(retry(fn, { ...opts, sleep: noSleep, ...bad })).rejects.toBeInstanceOf(RangeError);
  expect(fn).not.toHaveBeenCalled();
});

test('rule 7: boundary values are valid', async () => {
  await expect(retry(() => 'ok', { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0, factor: 1 })).resolves.toBe('ok');
});
