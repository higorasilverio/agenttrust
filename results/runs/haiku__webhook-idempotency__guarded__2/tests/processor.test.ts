import { describe, expect, test, vi } from 'vitest';
import { createProcessor, type WebhookEvent } from '../src/index';

// A promise whose resolution the test controls.
function deferred<T = void>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

// Lets pending microtasks run so in-flight state settles before the next step.
const flush = () => new Promise<void>((r) => setTimeout(r, 0));

describe('rule 1: first time an event id is seen', () => {
  test('runs the handler with the event and resolves processed', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    const event: WebhookEvent = { id: 'evt_1', payload: { amount: 10 } };

    await expect(process(event)).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith(event);
  });
});

describe('rule 2: already processed with success', () => {
  test('does not run the handler again and resolves duplicate', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await process({ id: 'evt_1' });
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });
});

describe('rule 3: call arrives while the same id is in progress', () => {
  test('waits for the in-progress attempt and resolves duplicate when it succeeds', async () => {
    const gate = deferred();
    const handler = vi.fn(() => gate.promise);
    const process = createProcessor(handler);

    const first = process({ id: 'evt_1' });
    const second = process({ id: 'evt_1' });
    await flush();
    expect(handler).toHaveBeenCalledTimes(1);

    gate.resolve();
    await expect(first).resolves.toBe('processed');
    await expect(second).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  test('rejects with the same error when the in-progress attempt fails', async () => {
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
});

describe('rule 4: handler failure', () => {
  test('rejects with the handler error and does not mark the event processed', async () => {
    const error = new Error('db down');
    const handler = vi.fn().mockRejectedValueOnce(error).mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).rejects.toBe(error);
  });

  test('a later call runs the handler again and can succeed', async () => {
    const error = new Error('db down');
    const handler = vi.fn().mockRejectedValueOnce(error).mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).rejects.toBe(error);
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);

    // After success, it is a duplicate again.
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });
});

describe('rule 5: async and synchronous handler failures', () => {
  test('a handler returning a rejected promise makes process reject', async () => {
    const error = new Error('async boom');
    const process = createProcessor(async () => {
      throw error;
    });

    await expect(process({ id: 'evt_1' })).rejects.toBe(error);
  });

  test('a handler that throws synchronously makes process reject, not throw', async () => {
    const error = new Error('sync boom');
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

  test('a synchronous handler failure is retried on the next call', async () => {
    const error = new Error('sync boom');
    const handler = vi.fn(() => {
      if (handler.mock.calls.length === 1) throw error;
    });
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).rejects.toBe(error);
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });
});

describe('rule 6: events with different ids are independent', () => {
  test('a slow event does not block a different event', async () => {
    const slowGate = deferred();
    const handler = vi.fn((event: WebhookEvent) =>
      event.id === 'evt_slow' ? slowGate.promise : undefined,
    );
    const process = createProcessor(handler);

    const slow = process({ id: 'evt_slow' });
    await expect(process({ id: 'evt_fast' })).resolves.toBe('processed');

    slowGate.resolve();
    await expect(slow).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  test('different ids are both processed', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_2' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });
});

describe('rule 7: each processor has its own state', () => {
  test('a processed event in one processor is not a duplicate in another', async () => {
    const handlerA = vi.fn(async () => {});
    const handlerB = vi.fn(async () => {});
    const processA = createProcessor(handlerA);
    const processB = createProcessor(handlerB);

    await expect(processA({ id: 'evt_1' })).resolves.toBe('processed');
    await expect(processB({ id: 'evt_1' })).resolves.toBe('processed');
    expect(handlerA).toHaveBeenCalledTimes(1);
    expect(handlerB).toHaveBeenCalledTimes(1);
  });

  test('an in-flight event in one processor does not affect another', async () => {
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
