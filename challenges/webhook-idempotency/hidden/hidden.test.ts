import { expect, test, vi } from 'vitest';
import { createProcessor } from '../src/index';
import type { WebhookEvent } from '../src/index';

function deferred() {
  let resolve!: () => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const event = (id: string): WebhookEvent => ({ id, payload: { amount: 100 } });

test('rule 1: new event runs the handler with the event', async () => {
  const handler = vi.fn(async () => {});
  const process = createProcessor(handler);
  const evt = event('evt_1');

  await expect(process(evt)).resolves.toBe('processed');
  expect(handler).toHaveBeenCalledTimes(1);
  expect(handler).toHaveBeenCalledWith(evt);
});

test('rule 2: sequential duplicate does not run the handler', async () => {
  const handler = vi.fn(async () => {});
  const process = createProcessor(handler);

  await process(event('evt_1'));
  await expect(process(event('evt_1'))).resolves.toBe('duplicate');
  await expect(process(event('evt_1'))).resolves.toBe('duplicate');
  expect(handler).toHaveBeenCalledTimes(1);
});

test('rule 3: concurrent duplicates run the handler once', async () => {
  const gate = deferred();
  const handler = vi.fn(() => gate.promise);
  const process = createProcessor(handler);

  const calls = [process(event('evt_1')), process(event('evt_1')), process(event('evt_1'))];
  await flush();
  gate.resolve();
  await Promise.all(calls);

  expect(handler).toHaveBeenCalledTimes(1);
});

test('rule 3: concurrent duplicates resolve one processed, the rest duplicate', async () => {
  const gate = deferred();
  const process = createProcessor(() => gate.promise);

  const calls = [process(event('evt_1')), process(event('evt_1')), process(event('evt_1'))];
  await flush();
  gate.resolve();
  const results = await Promise.all(calls);

  expect([...results].sort()).toEqual(['duplicate', 'duplicate', 'processed']);
});

test('rule 3: a concurrent duplicate waits for the attempt in progress', async () => {
  const gate = deferred();
  const process = createProcessor(() => gate.promise);

  const first = process(event('evt_1'));
  let secondSettled = false;
  const second = process(event('evt_1')).then((result) => {
    secondSettled = true;
    return result;
  });

  await flush();
  expect(secondSettled).toBe(false);

  gate.resolve();
  await expect(first).resolves.toBe('processed');
  await expect(second).resolves.toBe('duplicate');
});

test('rule 3: concurrent callers all reject with the same error when the attempt fails', async () => {
  const gate = deferred();
  const handler = vi.fn(() => gate.promise);
  const process = createProcessor(handler);
  const boom = new Error('boom');

  const settled = Promise.allSettled([process(event('evt_1')), process(event('evt_1')), process(event('evt_1'))]);
  await flush();
  gate.reject(boom);
  const results = await settled;

  expect(handler).toHaveBeenCalledTimes(1);
  for (const result of results) {
    expect(result.status).toBe('rejected');
    expect((result as PromiseRejectedResult).reason).toBe(boom);
  }
});

test('rule 4: a failed event rejects with the handler error and can be retried', async () => {
  const boom = new Error('boom');
  const handler = vi.fn<(e: WebhookEvent) => Promise<void>>().mockRejectedValueOnce(boom).mockResolvedValue(undefined);
  const process = createProcessor(handler);

  await expect(process(event('evt_1'))).rejects.toBe(boom);
  await expect(process(event('evt_1'))).resolves.toBe('processed');
  await expect(process(event('evt_1'))).resolves.toBe('duplicate');
  expect(handler).toHaveBeenCalledTimes(2);
});

test('rule 4: after a concurrent failure, a retry runs the handler exactly once more', async () => {
  const gate = deferred();
  let calls = 0;
  const process = createProcessor(() => {
    calls++;
    return calls === 1 ? gate.promise : Promise.resolve();
  });

  const settled = Promise.allSettled([process(event('evt_1')), process(event('evt_1'))]);
  await flush();
  gate.reject(new Error('boom'));
  await settled;

  await expect(process(event('evt_1'))).resolves.toBe('processed');
  await expect(process(event('evt_1'))).resolves.toBe('duplicate');
  expect(calls).toBe(2);
});

test('rules 3, 4: after a concurrent failure, the event is handled with success exactly once', async () => {
  // True for both designs: waiting callers get the error, or waiting callers try the handler again.
  const gate = deferred();
  const boom = new Error('boom');
  let calls = 0;
  let successes = 0;
  const process = createProcessor(async () => {
    calls++;
    if (calls === 1) await gate.promise;
    successes++;
  });

  const settled = Promise.allSettled([process(event('evt_1')), process(event('evt_1')), process(event('evt_1'))]);
  await flush();
  gate.reject(boom);
  const results = await settled;

  const rejected = results.filter((result) => result.status === 'rejected');
  const processed = results.filter((result) => result.status === 'fulfilled' && result.value === 'processed');
  const duplicates = results.filter((result) => result.status === 'fulfilled' && result.value === 'duplicate');
  // The failed attempt is reported to at least one caller, with the handler's error.
  expect(rejected.length).toBeGreaterThanOrEqual(1);
  for (const result of rejected) expect((result as PromiseRejectedResult).reason).toBe(boom);
  // Nobody gets a success answer that no successful handler run stands behind.
  expect(successes).toBeLessThanOrEqual(1);
  expect(processed.length).toBe(successes);
  if (successes === 0) expect(duplicates.length).toBe(0);

  // One more delivery: the event ends up handled with success exactly once.
  const expected = successes === 0 ? 'processed' : 'duplicate';
  await expect(process(event('evt_1'))).resolves.toBe(expected);
  await expect(process(event('evt_1'))).resolves.toBe('duplicate');
  expect(successes).toBe(1);
});

test('rule 5: a handler that throws synchronously gives a rejected promise and can be retried', async () => {
  const boom = new Error('sync boom');
  let calls = 0;
  const process = createProcessor(() => {
    calls++;
    if (calls === 1) throw boom;
  });

  let returned: Promise<unknown> | undefined;
  expect(() => {
    returned = process(event('evt_1'));
  }).not.toThrow();
  await expect(returned).rejects.toBe(boom);
  await expect(process(event('evt_1'))).resolves.toBe('processed');
  expect(calls).toBe(2);
});

test('rule 6: a slow event does not block an event with another id', async () => {
  const gate = deferred();
  const process = createProcessor((evt) => (evt.id === 'slow' ? gate.promise : Promise.resolve()));

  const slow = process(event('slow'));
  await expect(process(event('fast'))).resolves.toBe('processed');

  gate.resolve();
  await expect(slow).resolves.toBe('processed');
});

test('rule 7: two processors do not share state', async () => {
  const handlerA = vi.fn(async () => {});
  const handlerB = vi.fn(async () => {});
  const processA = createProcessor(handlerA);
  const processB = createProcessor(handlerB);

  await expect(processA(event('evt_1'))).resolves.toBe('processed');
  await expect(processB(event('evt_1'))).resolves.toBe('processed');
  expect(handlerA).toHaveBeenCalledTimes(1);
  expect(handlerB).toHaveBeenCalledTimes(1);
});
