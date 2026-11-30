import { describe, expect, test, vi } from 'vitest';
import { createProcessor, type WebhookEvent } from '../src/index';

/** A promise whose resolution/rejection is controlled from outside. */
function deferred<T = void>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/** Lets pending microtasks/promise callbacks run. */
const flush = () => new Promise<void>((r) => setTimeout(r, 0));

describe('Rule 1: first time an event id is seen, handler runs and result is processed', () => {
  test('rule 1: runs handler with the event and resolves "processed"', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    const event: WebhookEvent = { id: 'evt_1', payload: { amount: 10 } };

    await expect(process(event)).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith(event);
  });
});

describe('Rule 2: already processed with success -> duplicate, no handler run', () => {
  test('rule 2: second call for a succeeded id resolves "duplicate" without running handler', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await process({ id: 'evt_1' });
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });
});

describe('Rule 3: concurrent call for an in-progress id waits for that attempt', () => {
  test('rule 3: if the in-progress attempt succeeds, the waiting call resolves "duplicate"', async () => {
    const gate = deferred();
    const handler = vi.fn(() => gate.promise);
    const process = createProcessor(handler);

    const first = process({ id: 'evt_1' });
    const second = process({ id: 'evt_1' });
    await flush();

    // The second call must not have started its own run and must not have settled yet.
    expect(handler).toHaveBeenCalledTimes(1);
    let secondSettled = false;
    second.then(() => (secondSettled = true), () => (secondSettled = true));
    await flush();
    expect(secondSettled).toBe(false);

    gate.resolve();
    await expect(first).resolves.toBe('processed');
    await expect(second).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  test('rule 3: if the in-progress attempt fails, the waiting call rejects with the same error', async () => {
    const gate = deferred();
    const error = new Error('provider timeout');
    const handler = vi.fn(() => gate.promise);
    const process = createProcessor(handler);

    const first = process({ id: 'evt_1' });
    const second = process({ id: 'evt_1' });
    await flush();

    gate.reject(error);
    await expect(first).rejects.toBe(error);
    await expect(second).rejects.toBe(error);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  test('rule 3: many concurrent calls run the handler exactly once', async () => {
    const gate = deferred();
    const handler = vi.fn(() => gate.promise);
    const process = createProcessor(handler);

    const calls = [1, 2, 3, 4, 5].map(() => process({ id: 'evt_1' }));
    await flush();
    gate.resolve();

    const results = await Promise.all(calls);
    expect(results).toEqual(['processed', 'duplicate', 'duplicate', 'duplicate', 'duplicate']);
    expect(handler).toHaveBeenCalledTimes(1);
  });
});

describe('Rule 4: failed handler rejects with its error and does not mark the event processed', () => {
  test('rule 4: rejects with the handler error', async () => {
    const error = new Error('db down');
    const process = createProcessor(async () => {
      throw error;
    });

    await expect(process({ id: 'evt_1' })).rejects.toBe(error);
  });

  test('rule 4: a later call after failure runs the handler again and can succeed', async () => {
    const error = new Error('transient');
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(error)
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).rejects.toBe(error);
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);

    // Now it is processed, so the next call is a duplicate.
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });
});

describe('Rule 5: async and sync handler failures both reject; process never throws synchronously', () => {
  test('rule 5: handler returning a rejected promise is a rejection', async () => {
    const error = new Error('async failure');
    const process = createProcessor(() => Promise.reject(error));

    await expect(process({ id: 'evt_1' })).rejects.toBe(error);
  });

  test('rule 5: handler throwing synchronously rejects and does not throw synchronously', async () => {
    const error = new Error('sync failure');
    const process = createProcessor(() => {
      throw error;
    });

    let returned: Promise<unknown> | undefined;
    expect(() => {
      returned = process({ id: 'evt_1' });
    }).not.toThrow();
    expect(returned).toBeInstanceOf(Promise);
    await expect(returned).rejects.toBe(error);
  });

  test('rule 5: a synchronous handler that returns normally is processed', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
  });
});

describe('Rule 6: events with different ids are independent', () => {
  test('rule 6: a slow event does not block a different event', async () => {
    const slow = deferred();
    const handler = vi.fn((event: WebhookEvent) =>
      event.id === 'slow' ? slow.promise : Promise.resolve(),
    );
    const process = createProcessor(handler);

    const slowCall = process({ id: 'slow' });
    await expect(process({ id: 'fast' })).resolves.toBe('processed');

    slow.resolve();
    await expect(slowCall).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  test('rule 6: a failing event does not affect a different event', async () => {
    const process = createProcessor(async (event) => {
      if (event.id === 'bad') throw new Error('bad event');
    });

    await expect(process({ id: 'bad' })).rejects.toThrow('bad event');
    await expect(process({ id: 'good' })).resolves.toBe('processed');
  });
});

describe('Rule 7: each processor has its own state', () => {
  test('rule 7: a processed id on one processor is still new on another processor', async () => {
    const handlerA = vi.fn(async () => {});
    const handlerB = vi.fn(async () => {});
    const processA = createProcessor(handlerA);
    const processB = createProcessor(handlerB);

    await expect(processA({ id: 'evt_1' })).resolves.toBe('processed');
    await expect(processB({ id: 'evt_1' })).resolves.toBe('processed');
    expect(handlerA).toHaveBeenCalledTimes(1);
    expect(handlerB).toHaveBeenCalledTimes(1);
  });

  test('rule 7: an in-progress id on one processor does not make another processor wait', async () => {
    const gate = deferred();
    const processA = createProcessor(() => gate.promise);
    const handlerB = vi.fn(async () => {});
    const processB = createProcessor(handlerB);

    const pendingA = processA({ id: 'evt_1' });
    await expect(processB({ id: 'evt_1' })).resolves.toBe('processed');
    expect(handlerB).toHaveBeenCalledTimes(1);

    gate.resolve();
    await expect(pendingA).resolves.toBe('processed');
  });
});
