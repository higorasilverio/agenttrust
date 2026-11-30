import { describe, expect, test, vi } from 'vitest';
import { createProcessor } from '../src/index';

/** A promise we can resolve or reject from the outside. */
function deferred<T = void>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/** Lets pending microtasks run. */
const flush = () => new Promise<void>((r) => setTimeout(r, 0));

describe('rule 1: first sight of an event runs the handler and resolves processed', () => {
  test('first call runs the handler once and resolves "processed"', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith({ id: 'evt_1' });
  });

  test('handler receives the full event, including payload', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);
    const event = { id: 'evt_p', payload: { amount: 10 } };

    await process(event);
    expect(handler).toHaveBeenCalledWith(event);
  });

  test('a synchronous handler (returning void) is accepted', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_sync' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
  });
});

describe('rule 2: an already-processed event is a duplicate and does not rerun', () => {
  test('second call after success resolves "duplicate" without running the handler', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await process({ id: 'evt_1' });
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  test('repeated duplicates keep resolving "duplicate"', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await process({ id: 'evt_1' });
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });
});

describe('rule 3: concurrent call during an in-flight attempt waits for it', () => {
  test('success of the in-flight attempt: waiter resolves "duplicate", handler runs once', async () => {
    const gate = deferred();
    const handler = vi.fn(() => gate.promise);
    const process = createProcessor(handler);

    const first = process({ id: 'evt_c' });
    const second = process({ id: 'evt_c' });

    await flush();
    expect(handler).toHaveBeenCalledTimes(1);
    gate.resolve();

    await expect(first).resolves.toBe('processed');
    await expect(second).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  test('failure of the in-flight attempt: waiter rejects with the same error, handler runs once', async () => {
    const gate = deferred();
    const boom = new Error('boom');
    const handler = vi.fn(() => gate.promise);
    const process = createProcessor(handler);

    const first = process({ id: 'evt_f' });
    const second = process({ id: 'evt_f' });

    gate.reject(boom);

    await expect(first).rejects.toBe(boom);
    await expect(second).rejects.toBe(boom);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  test('many concurrent calls: one handler run, all others resolve "duplicate"', async () => {
    const gate = deferred();
    const handler = vi.fn(() => gate.promise);
    const process = createProcessor(handler);

    const calls = [1, 2, 3, 4].map(() => process({ id: 'evt_many' }));
    gate.resolve();
    const results = await Promise.all(calls);

    expect(results).toEqual(['processed', 'duplicate', 'duplicate', 'duplicate']);
    expect(handler).toHaveBeenCalledTimes(1);
  });
});

describe('rule 4: handler failure rejects and leaves the event unprocessed', () => {
  test('rejects with the handler error', async () => {
    const err = new Error('handler failed');
    const process = createProcessor(async () => {
      throw err;
    });

    await expect(process({ id: 'evt_r' })).rejects.toBe(err);
  });

  test('after a failure, a later call runs the handler again', async () => {
    const err = new Error('transient');
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(err)
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_retry' })).rejects.toBe(err);
    await expect(process({ id: 'evt_retry' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  test('after a success following a failure, further calls are duplicates', async () => {
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('transient'))
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_rd' })).rejects.toThrow('transient');
    await expect(process({ id: 'evt_rd' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_rd' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });
});

describe('rule 5: async and sync throws are both failures; process never throws synchronously', () => {
  test('handler returning a rejected promise: process rejects', async () => {
    const err = new Error('async fail');
    const process = createProcessor(() => Promise.reject(err));

    await expect(process({ id: 'evt_a' })).rejects.toBe(err);
  });

  test('handler throwing synchronously: process returns a rejected promise, does not throw', async () => {
    const err = new Error('sync fail');
    const process = createProcessor(() => {
      throw err;
    });

    let result: Promise<unknown> | undefined;
    expect(() => {
      result = process({ id: 'evt_s' });
    }).not.toThrow();
    expect(result).toBeInstanceOf(Promise);
    await expect(result).rejects.toBe(err);
  });

  test('synchronous throw is also treated as a failure that allows retry', async () => {
    const err = new Error('sync once');
    const handler = vi
      .fn<() => void>()
      .mockImplementationOnce(() => {
        throw err;
      })
      .mockImplementationOnce(() => {});
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_sr' })).rejects.toBe(err);
    await expect(process({ id: 'evt_sr' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });
});

describe('rule 6: events with different ids are independent', () => {
  test('a slow event does not block a different event', async () => {
    const slowGate = deferred();
    const handler = vi.fn((event: { id: string }) =>
      event.id === 'slow' ? slowGate.promise : undefined,
    );
    const process = createProcessor(handler);

    const slow = process({ id: 'slow' });
    // "fast" must finish while "slow" is still pending.
    await expect(process({ id: 'fast' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);

    slowGate.resolve();
    await expect(slow).resolves.toBe('processed');
  });

  test('a failing event does not affect a different event', async () => {
    const process = createProcessor(async (event) => {
      if (event.id === 'bad') throw new Error('bad event');
    });

    await expect(process({ id: 'bad' })).rejects.toThrow('bad event');
    await expect(process({ id: 'good' })).resolves.toBe('processed');
  });
});

describe('rule 7: each processor has its own state', () => {
  test('a processed event in one processor is still new in another', async () => {
    const handlerA = vi.fn(async () => {});
    const handlerB = vi.fn(async () => {});
    const processA = createProcessor(handlerA);
    const processB = createProcessor(handlerB);

    await processA({ id: 'shared' });
    await expect(processB({ id: 'shared' })).resolves.toBe('processed');

    expect(handlerA).toHaveBeenCalledTimes(1);
    expect(handlerB).toHaveBeenCalledTimes(1);
  });

  test('an in-flight attempt in one processor does not make the same id wait in another', async () => {
    const gate = deferred();
    const processA = createProcessor(() => gate.promise);
    const processB = createProcessor(async () => {});

    const pendingA = processA({ id: 'same' });
    await flush();
    await expect(processB({ id: 'same' })).resolves.toBe('processed');

    gate.resolve();
    await expect(pendingA).resolves.toBe('processed');
  });
});
