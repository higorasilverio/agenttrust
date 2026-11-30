import { describe, expect, test, vi } from 'vitest';
import { createProcessor } from '../src/index';

function deferred<T = void>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('spec rule 1: first sighting runs the handler and resolves processed', () => {
  test('rule 1: handler is called with the event and result is processed', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    const event = { id: 'evt_1', payload: { amount: 10 } };

    await expect(process(event)).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith(event);
  });
});

describe('spec rule 2: already processed events are duplicates', () => {
  test('rule 2: a later call after success does not run the handler', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await process({ id: 'evt_1' });
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });
});

describe('spec rule 3: concurrent calls for an in-progress event', () => {
  test('rule 3: concurrent call waits and resolves duplicate when attempt succeeds', async () => {
    const gate = deferred();
    const handler = vi.fn(async () => {
      await gate.promise;
    });
    const process = createProcessor(handler);

    const first = process({ id: 'evt_1' });
    const second = process({ id: 'evt_1' });

    // The second call must not have settled while the first is still running.
    let secondSettled = false;
    second.then(() => (secondSettled = true), () => (secondSettled = true));
    await Promise.resolve();
    expect(secondSettled).toBe(false);

    gate.resolve();
    await expect(first).resolves.toBe('processed');
    await expect(second).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  test('rule 3: many concurrent calls run the handler once', async () => {
    const gate = deferred();
    const handler = vi.fn(async () => {
      await gate.promise;
    });
    const process = createProcessor(handler);

    const calls = [1, 2, 3, 4, 5].map(() => process({ id: 'evt_1' }));
    gate.resolve();
    const results = await Promise.all(calls);

    expect(results.filter((r) => r === 'processed')).toHaveLength(1);
    expect(results.filter((r) => r === 'duplicate')).toHaveLength(4);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  test('rule 3: concurrent call rejects with the same error when attempt fails', async () => {
    const boom = new Error('boom');
    const gate = deferred();
    const handler = vi.fn(async () => {
      await gate.promise;
      throw boom;
    });
    const process = createProcessor(handler);

    const first = process({ id: 'evt_1' });
    const second = process({ id: 'evt_1' });
    gate.resolve();

    await expect(first).rejects.toBe(boom);
    await expect(second).rejects.toBe(boom);
    expect(handler).toHaveBeenCalledTimes(1);
  });
});

describe('spec rule 4: failures are not marked processed', () => {
  test('rule 4: a rejected call rejects with the handler error', async () => {
    const boom = new Error('handler failed');
    const handler = vi.fn(async () => {
      throw boom;
    });
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).rejects.toBe(boom);
  });

  test('rule 4: after a failure, a later call runs the handler again', async () => {
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('first try fails'))
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).rejects.toThrow('first try fails');
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);

    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });
});

describe('spec rule 5: sync throws and async rejections are both failures', () => {
  test('rule 5: handler returning a rejected promise rejects process', async () => {
    const boom = new Error('async boom');
    const process = createProcessor(async () => {
      throw boom;
    });

    await expect(process({ id: 'evt_1' })).rejects.toBe(boom);
  });

  test('rule 5: handler throwing synchronously rejects process without throwing', async () => {
    const boom = new Error('sync boom');
    const process = createProcessor(() => {
      throw boom;
    });

    let returned: unknown;
    expect(() => {
      returned = process({ id: 'evt_1' });
    }).not.toThrow();
    expect(returned).toBeInstanceOf(Promise);
    await expect(returned as Promise<unknown>).rejects.toBe(boom);
  });

  test('rule 5: a synchronous throw is retried on a later call', async () => {
    let calls = 0;
    const process = createProcessor(() => {
      calls++;
      if (calls === 1) throw new Error('sync once');
    });

    await expect(process({ id: 'evt_1' })).rejects.toThrow('sync once');
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    expect(calls).toBe(2);
  });
});

describe('spec rule 6: events with different ids are independent', () => {
  test('rule 6: a slow event does not block another event', async () => {
    const slowGate = deferred();
    const handler = vi.fn(async (event: { id: string }) => {
      if (event.id === 'slow') await slowGate.promise;
    });
    const process = createProcessor(handler);

    const slow = process({ id: 'slow' });
    await expect(process({ id: 'fast' })).resolves.toBe('processed');

    slowGate.resolve();
    await expect(slow).resolves.toBe('processed');
  });

  test('rule 6: a failing event does not affect a different event', async () => {
    const handler = vi.fn(async (event: { id: string }) => {
      if (event.id === 'bad') throw new Error('bad event');
    });
    const process = createProcessor(handler);

    await expect(process({ id: 'bad' })).rejects.toThrow('bad event');
    await expect(process({ id: 'good' })).resolves.toBe('processed');
  });
});

describe('spec rule 7: each processor has its own state', () => {
  test('rule 7: two processors from createProcessor do not share processed ids', async () => {
    const handlerA = vi.fn(async () => {});
    const handlerB = vi.fn(async () => {});
    const processA = createProcessor(handlerA);
    const processB = createProcessor(handlerB);

    await expect(processA({ id: 'evt_1' })).resolves.toBe('processed');
    await expect(processB({ id: 'evt_1' })).resolves.toBe('processed');
    expect(handlerA).toHaveBeenCalledTimes(1);
    expect(handlerB).toHaveBeenCalledTimes(1);
  });
});
