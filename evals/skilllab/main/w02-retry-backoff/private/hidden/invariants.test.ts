import { expect, test } from 'vitest';
import { retry } from '../src/retry';
import type { RetryOptions } from '../src/retry';

/** A fake sleep: it records the waits and never uses a timer. */
function harness(overrides: Partial<RetryOptions> = {}) {
  const sleeps: number[] = [];
  const events: string[] = [];
  const options: RetryOptions = {
    maxAttempts: 3,
    baseDelayMs: 100,
    factor: 2,
    maxDelayMs: 500,
    sleep: async (ms: number) => {
      events.push(`sleep-start:${ms}`);
      await Promise.resolve();
      sleeps.push(ms);
      events.push(`sleep-end:${ms}`);
    },
    ...overrides,
  };
  let calls = 0;
  /** Fails `failures` times with a new error each time, then succeeds. */
  const failing = (failures: number, value = 'ok') => {
    const errors: Error[] = [];
    const operation = async () => {
      calls++;
      events.push(`call:${calls}`);
      if (calls <= failures) {
        const error = new Error(`failure ${calls}`);
        errors.push(error);
        throw error;
      }
      return value;
    };
    return { operation, errors };
  };
  return { options, sleeps, events, failing, calls: () => calls };
}

async function rejection(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error('expected a rejection, but the promise resolved');
}

test('a first call that succeeds: its value, 1 call, no wait', async () => {
  const h = harness();
  const { operation } = h.failing(0, 'first');
  await expect(retry(operation, h.options)).resolves.toBe('first');
  expect(h.calls()).toBe(1);
  expect(h.sleeps).toEqual([]);
});

test('two failures then a success: the value, 3 calls, waits 100 and 200', async () => {
  const h = harness({ maxAttempts: 5 });
  const { operation } = h.failing(2, 'third time');
  await expect(retry(operation, h.options)).resolves.toBe('third time');
  expect(h.calls()).toBe(3);
  expect(h.sleeps).toEqual([100, 200]);
});

test('maxAttempts is the total number of calls', async () => {
  for (const maxAttempts of [2, 3, 6]) {
    const h = harness({ maxAttempts });
    const { operation } = h.failing(Infinity);
    await rejection(retry(operation, h.options));
    expect(h.calls()).toBe(maxAttempts);
  }
});

test('the last allowed attempt can still succeed', async () => {
  const h = harness({ maxAttempts: 3 });
  const { operation } = h.failing(2, 'just in time');
  await expect(retry(operation, h.options)).resolves.toBe('just in time');
  expect(h.calls()).toBe(3);
});

test('when every attempt fails, it rejects with the error of the last attempt', async () => {
  const h = harness({ maxAttempts: 3 });
  const { operation, errors } = h.failing(Infinity);
  const error = await rejection(retry(operation, h.options));
  expect(errors).toHaveLength(3);
  expect(error).toBe(errors[2]);
});

test('there is no wait after the last failed attempt', async () => {
  const h = harness({ maxAttempts: 3 });
  const { operation } = h.failing(Infinity);
  await rejection(retry(operation, h.options));
  expect(h.sleeps).toEqual([100, 200]);
  expect(h.events[h.events.length - 1]).toBe('call:3');
});

test('the wait grows by the factor and stops at maxDelayMs', async () => {
  const h = harness({ maxAttempts: 6 });
  const { operation } = h.failing(Infinity);
  await rejection(retry(operation, h.options));
  expect(h.sleeps).toEqual([100, 200, 400, 500, 500]);
});

test('maxAttempts 1: one call, no wait, the error comes back', async () => {
  const h = harness({ maxAttempts: 1 });
  const { operation, errors } = h.failing(Infinity);
  const error = await rejection(retry(operation, h.options));
  expect(error).toBe(errors[0]);
  expect(h.calls()).toBe(1);
  expect(h.sleeps).toEqual([]);
});

test('each wait is finished before the next call starts', async () => {
  const h = harness({ maxAttempts: 3 });
  const { operation } = h.failing(2);
  await retry(operation, h.options);
  expect(h.events).toEqual(['call:1', 'sleep-start:100', 'sleep-end:100', 'call:2', 'sleep-start:200', 'sleep-end:200', 'call:3']);
});

test('maxAttempts 0 is rejected with RangeError and the operation is not called', async () => {
  const h = harness({ maxAttempts: 0 });
  const { operation } = h.failing(0);
  const error = await rejection((async () => retry(operation, h.options))());
  expect(error).toBeInstanceOf(RangeError);
  expect(h.calls()).toBe(0);
  expect(h.sleeps).toEqual([]);
});
