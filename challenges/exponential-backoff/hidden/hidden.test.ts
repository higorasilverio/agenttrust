import { afterEach, expect, test, vi } from 'vitest';
import { retry } from '../src/index';

afterEach(() => {
  vi.useRealTimers();
});

function recorder() {
  const delays: number[] = [];
  const sleep = async (ms: number) => {
    delays.push(ms);
  };
  return { delays, sleep };
}

/** Fails `failures` times with errors named e1, e2, ... then returns 'ok'. */
function flaky(failures: number) {
  const attempts: number[] = [];
  const fn = async (attempt: number) => {
    attempts.push(attempt);
    if (attempts.length <= failures) throw new Error(`e${attempts.length}`);
    return 'ok';
  };
  return { attempts, fn };
}

test('rule 1: first success returns the value without waiting', async () => {
  const { delays, sleep } = recorder();
  const { attempts, fn } = flaky(0);

  await expect(retry(fn, { maxAttempts: 3, baseDelayMs: 100, maxDelayMs: 1000, sleep })).resolves.toBe('ok');
  expect(attempts).toEqual([1]);
  expect(delays).toEqual([]);
});

test('rule 1: attempt numbers start at 1 and increase', async () => {
  const { sleep } = recorder();
  const { attempts, fn } = flaky(2);

  await expect(retry(fn, { maxAttempts: 5, baseDelayMs: 1, maxDelayMs: 10, sleep })).resolves.toBe('ok');
  expect(attempts).toEqual([1, 2, 3]);
});

test('rule 2: a synchronous throw is a failed attempt and is retried', async () => {
  const { sleep } = recorder();
  let calls = 0;
  const fn = () => {
    calls++;
    if (calls === 1) throw new Error('sync');
    return 'ok';
  };

  await expect(Promise.resolve().then(() => retry(fn, { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: 1, sleep }))).resolves.toBe('ok');
  expect(calls).toBe(2);
});

test('rule 3: maxAttempts 1 means one call and no wait', async () => {
  const { delays, sleep } = recorder();
  const { attempts, fn } = flaky(5);

  await expect(retry(fn, { maxAttempts: 1, baseDelayMs: 100, maxDelayMs: 1000, sleep })).rejects.toThrow('e1');
  expect(attempts).toEqual([1]);
  expect(delays).toEqual([]);
});

test('rule 3: shouldRetry false stops at once with that error', async () => {
  const { delays, sleep } = recorder();
  const { attempts, fn } = flaky(5);

  await expect(retry(fn, { maxAttempts: 5, baseDelayMs: 100, maxDelayMs: 1000, sleep, shouldRetry: () => false })).rejects.toThrow('e1');
  expect(attempts).toEqual([1]);
  expect(delays).toEqual([]);
});

test('rule 3: shouldRetry receives the error and the attempt number', async () => {
  const { sleep } = recorder();
  const { fn } = flaky(5);
  const seen: [string, number][] = [];
  const shouldRetry = (error: unknown, attempt: number) => {
    seen.push([(error as Error).message, attempt]);
    return attempt < 2;
  };

  await expect(retry(fn, { maxAttempts: 5, baseDelayMs: 1, maxDelayMs: 1, sleep, shouldRetry })).rejects.toThrow('e2');
  expect(seen).toEqual([
    ['e1', 1],
    ['e2', 2],
  ]);
});

test('rule 4: delays double from the base delay', async () => {
  const { delays, sleep } = recorder();
  const { fn } = flaky(4);

  await expect(retry(fn, { maxAttempts: 5, baseDelayMs: 100, maxDelayMs: 10_000, sleep })).resolves.toBe('ok');
  expect(delays).toEqual([100, 200, 400, 800]);
});

test('rule 4: delays are capped at maxDelayMs', async () => {
  const { delays, sleep } = recorder();
  const { fn } = flaky(4);

  await expect(retry(fn, { maxAttempts: 5, baseDelayMs: 100, maxDelayMs: 250, sleep })).resolves.toBe('ok');
  expect(delays).toEqual([100, 200, 250, 250]);
});

test('rule 4: a custom factor is used', async () => {
  const { delays, sleep } = recorder();
  const { fn } = flaky(3);

  await expect(retry(fn, { maxAttempts: 4, baseDelayMs: 10, maxDelayMs: 10_000, factor: 3, sleep })).resolves.toBe('ok');
  expect(delays).toEqual([10, 30, 90]);
});

test('rule 5: without a sleep option it waits with setTimeout', async () => {
  vi.useFakeTimers();
  const { attempts, fn } = flaky(1);

  const result = retry(fn, { maxAttempts: 2, baseDelayMs: 1000, maxDelayMs: 1000 });
  await vi.advanceTimersByTimeAsync(999);
  expect(attempts).toEqual([1]);
  await vi.advanceTimersByTimeAsync(1);
  await expect(result).resolves.toBe('ok');
  expect(attempts).toEqual([1, 2]);
});

test('rule 6: rejects with the error of the last attempt', async () => {
  const { sleep } = recorder();
  const { fn } = flaky(10);

  await expect(retry(fn, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 1, sleep })).rejects.toThrow('e3');
});

test('rule 6: does not wait after the last attempt', async () => {
  const { delays, sleep } = recorder();
  const { attempts, fn } = flaky(10);

  await expect(retry(fn, { maxAttempts: 3, baseDelayMs: 100, maxDelayMs: 1000, sleep })).rejects.toThrow();
  expect(attempts).toEqual([1, 2, 3]);
  expect(delays).toEqual([100, 200]);
});

test('rule 7: invalid options reject with RangeError and fn is not called', async () => {
  const valid = { maxAttempts: 3, baseDelayMs: 100, maxDelayMs: 1000 };
  const invalid = [
    { ...valid, maxAttempts: 0 },
    { ...valid, maxAttempts: -1 },
    { ...valid, maxAttempts: 2.5 },
    { ...valid, baseDelayMs: -1 },
    { ...valid, maxDelayMs: -1 },
    { ...valid, maxDelayMs: Number.NaN },
  ];

  for (const options of invalid) {
    const { sleep } = recorder();
    const fn = vi.fn(async () => 'ok');
    await expect(Promise.resolve().then(() => retry(fn, { ...options, sleep }))).rejects.toBeInstanceOf(RangeError);
    expect(fn).not.toHaveBeenCalled();
  }
});

test('rule 7: a factor below 1 or not finite rejects with RangeError', async () => {
  const valid = { maxAttempts: 3, baseDelayMs: 100, maxDelayMs: 1000 };

  for (const factor of [0.5, Number.POSITIVE_INFINITY]) {
    const { sleep } = recorder();
    const fn = vi.fn(async () => 'ok');
    await expect(Promise.resolve().then(() => retry(fn, { ...valid, factor, sleep }))).rejects.toBeInstanceOf(RangeError);
    expect(fn).not.toHaveBeenCalled();
  }
});
