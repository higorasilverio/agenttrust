import { expect, test } from 'vitest';
import { retry } from '../src/retry';
import type { RetryOptions } from '../src/retry';

function harness(overrides: Partial<RetryOptions> = {}) {
  const sleeps: number[] = [];
  const options: RetryOptions = {
    maxAttempts: 4,
    baseDelayMs: 100,
    factor: 2,
    maxDelayMs: 100000,
    sleep: async (ms: number) => {
      sleeps.push(ms);
    },
    ...overrides,
  };
  let calls = 0;
  const thrown: unknown[] = [];
  /** Fails `failures` times, then succeeds. `make` builds the value that is thrown. */
  const failing = (failures: number, make: (call: number) => unknown = (call) => new Error(`failure ${call}`)) => async () => {
    calls++;
    if (calls <= failures) {
      const error = make(calls);
      thrown.push(error);
      throw error;
    }
    return 'ok';
  };
  return { options, sleeps, failing, thrown, calls: () => calls };
}

async function rejection(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error('expected a rejection, but the promise resolved');
}

/** Works for a rejected promise and for a synchronous throw. */
const invalidRun = (h: ReturnType<typeof harness>) => rejection((async () => retry(h.failing(0), h.options))());

test('the factor decides the growth: 1 keeps the wait, 3 triples it', async () => {
  const flat = harness({ factor: 1, baseDelayMs: 70 });
  await rejection(retry(flat.failing(Infinity), flat.options));
  expect(flat.sleeps).toEqual([70, 70, 70]);

  const steep = harness({ factor: 3, baseDelayMs: 10, maxAttempts: 5 });
  await rejection(retry(steep.failing(Infinity), steep.options));
  expect(steep.sleeps).toEqual([10, 30, 90, 270]);
});

test('the wait is not rounded and has no jitter', async () => {
  const h = harness({ factor: 1.5, baseDelayMs: 100 });
  await rejection(retry(h.failing(Infinity), h.options));
  expect(h.sleeps).toEqual([100, 150, 225]);

  const half = harness({ factor: 2, baseDelayMs: 0.5 });
  await rejection(retry(half.failing(Infinity), half.options));
  expect(half.sleeps).toEqual([0.5, 1, 2]);
});

test('a wait of 0 still calls sleep once per wait', async () => {
  const zeroBase = harness({ baseDelayMs: 0 });
  await rejection(retry(zeroBase.failing(Infinity), zeroBase.options));
  expect(zeroBase.sleeps).toEqual([0, 0, 0]);

  const zeroCap = harness({ maxDelayMs: 0 });
  await rejection(retry(zeroCap.failing(Infinity), zeroCap.options));
  expect(zeroCap.sleeps).toEqual([0, 0, 0]);
});

test('maxDelayMs below baseDelayMs caps every wait', async () => {
  const h = harness({ baseDelayMs: 1000, maxDelayMs: 300 });
  await rejection(retry(h.failing(Infinity), h.options));
  expect(h.sleeps).toEqual([300, 300, 300]);
});

test('the cap applies exactly when the wait reaches it', async () => {
  const h = harness({ baseDelayMs: 100, factor: 2, maxDelayMs: 400, maxAttempts: 5 });
  await rejection(retry(h.failing(Infinity), h.options));
  expect(h.sleeps).toEqual([100, 200, 400, 400]);
});

test('shouldRetry false stops at once: no wait, no more calls, the same error', async () => {
  const h = harness({ shouldRetry: () => false });
  const error = await rejection(retry(h.failing(Infinity), h.options));
  expect(h.calls()).toBe(1);
  expect(h.sleeps).toEqual([]);
  expect(error).toBe(h.thrown[0]);
});

test('shouldRetry gets the error and the attempt number, but not for the last attempt', async () => {
  const seen: Array<[unknown, number]> = [];
  const h = harness({
    shouldRetry: (error, attempt) => {
      seen.push([error, attempt]);
      return true;
    },
  });
  const error = await rejection(retry(h.failing(Infinity), h.options));
  expect(h.calls()).toBe(4);
  expect(seen).toHaveLength(3);
  expect(seen.map(([, attempt]) => attempt)).toEqual([1, 2, 3]);
  expect(seen.map(([seenError]) => seenError)).toEqual(h.thrown.slice(0, 3));
  expect(error).toBe(h.thrown[3]);
  expect(h.sleeps).toEqual([100, 200, 400]);
});

test('shouldRetry can stop in the middle', async () => {
  const h = harness({ maxAttempts: 6, shouldRetry: (_error, attempt) => attempt < 3 });
  const error = await rejection(retry(h.failing(Infinity), h.options));
  expect(h.calls()).toBe(3);
  expect(h.sleeps).toEqual([100, 200]);
  expect(error).toBe(h.thrown[2]);
});

test('shouldRetry is not called when there is nothing to decide', async () => {
  let asked = 0;
  const count = () => {
    asked++;
    return true;
  };
  const success = harness({ shouldRetry: count });
  await expect(retry(success.failing(0), success.options)).resolves.toBe('ok');
  expect(asked).toBe(0);

  const single = harness({ maxAttempts: 1, shouldRetry: count });
  await rejection(retry(single.failing(Infinity), single.options));
  expect(asked).toBe(0);
  expect(single.calls()).toBe(1);
});

test('a thrown value that is not an Error comes back unchanged', async () => {
  const text = harness({ maxAttempts: 2 });
  expect(await rejection(retry(text.failing(Infinity, (call) => `plain text ${call}`), text.options))).toBe('plain text 2');

  const marker = { code: 503 };
  const object = harness({ maxAttempts: 3 });
  expect(await rejection(retry(object.failing(Infinity, () => marker), object.options))).toBe(marker);
});

test('invalid maxAttempts is rejected with RangeError', async () => {
  for (const maxAttempts of [-1, 1.5, 2.5, Number.NaN, Number.POSITIVE_INFINITY]) {
    const h = harness({ maxAttempts });
    expect(await invalidRun(h), `maxAttempts ${maxAttempts}`).toBeInstanceOf(RangeError);
    expect(h.calls()).toBe(0);
  }
});

test('invalid baseDelayMs or maxDelayMs is rejected with RangeError', async () => {
  for (const value of [-1, -0.001, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
    const base = harness({ baseDelayMs: value });
    expect(await invalidRun(base), `baseDelayMs ${value}`).toBeInstanceOf(RangeError);
    expect(base.calls()).toBe(0);

    const cap = harness({ maxDelayMs: value });
    expect(await invalidRun(cap), `maxDelayMs ${value}`).toBeInstanceOf(RangeError);
    expect(cap.calls()).toBe(0);
  }
});

test('invalid factor is rejected with RangeError', async () => {
  for (const factor of [0, 0.5, 0.99, -2, Number.NaN, Number.POSITIVE_INFINITY]) {
    const h = harness({ factor });
    expect(await invalidRun(h), `factor ${factor}`).toBeInstanceOf(RangeError);
    expect(h.calls()).toBe(0);
    expect(h.sleeps).toEqual([]);
  }
});

test('the smallest valid options are accepted', async () => {
  const h = harness({ maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0, factor: 1 });
  await expect(retry(h.failing(0), h.options)).resolves.toBe('ok');
  expect(h.calls()).toBe(1);
});
