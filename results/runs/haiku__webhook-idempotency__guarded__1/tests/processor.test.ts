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

describe('SPEC rule 1: first time an event id is seen', () => {
  test('runs the handler with the event and resolves processed', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    const event = { id: 'evt_1', payload: { amount: 10 } };

    await expect(process(event)).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith(event);
  });
});

describe('SPEC rule 2: already processed with success', () => {
  test('does not run the handler again and resolves duplicate', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await process({ id: 'evt_1' });
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });
});

describe('SPEC rule 3: call arrives while the same id is in progress', () => {
  test('waits and resolves duplicate when the in-progress attempt succeeds', async () => {
    const gate = deferred();
    const handler = vi.fn(() => gate.promise);
    const process = createProcessor(handler);

    const first = process({ id: 'evt_1' });
    const second = process({ id: 'evt_1' });
    let secondSettled = false;
    second.then(() => (secondSettled = true));

    await Promise.resolve();
    await Promise.resolve();
    expect(secondSettled).toBe(false);
    expect(handler).toHaveBeenCalledTimes(1);

    gate.resolve();
    await expect(first).resolves.toBe('processed');
    await expect(second).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  test('rejects with the same error when the in-progress attempt fails', async () => {
    const gate = deferred();
    const error = new Error('boom');
    const handler = vi.fn(() => gate.promise);
    const process = createProcessor(handler);

    const first = process({ id: 'evt_1' });
    const second = process({ id: 'evt_1' });

    gate.reject(error);
    await expect(first).rejects.toBe(error);
    await expect(second).rejects.toBe(error);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  test('many concurrent calls for the same id run the handler once', async () => {
    const gate = deferred();
    const handler = vi.fn(() => gate.promise);
    const process = createProcessor(handler);

    const calls = Array.from({ length: 5 }, () => process({ id: 'evt_1' }));
    gate.resolve();
    const results = await Promise.all(calls);

    expect(results.filter((r) => r === 'processed')).toHaveLength(1);
    expect(results.filter((r) => r === 'duplicate')).toHaveLength(4);
    expect(handler).toHaveBeenCalledTimes(1);
  });
});

describe('SPEC rule 4: handler fails', () => {
  test('rejects with the handler error and does not mark the event processed', async () => {
    const error = new Error('handler failed');
    const handler = vi
      .fn<(e: { id: string }) => Promise<void>>()
      .mockRejectedValueOnce(error)
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).rejects.toBe(error);
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });
});

describe('SPEC rule 5: sync throw and rejected promise are both failures', () => {
  test('a rejected promise from the handler rejects process', async () => {
    const error = new Error('async failure');
    const process = createProcessor(async () => {
      throw error;
    });

    await expect(process({ id: 'evt_1' })).rejects.toBe(error);
  });

  test('a synchronous throw from the handler rejects process without throwing synchronously', async () => {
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

  test('a synchronous throw is retried on a later call like any failure', async () => {
    const handler = vi
      .fn<(e: { id: string }) => void>()
      .mockImplementationOnce(() => {
        throw new Error('sync');
      })
      .mockImplementationOnce(() => {});
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).rejects.toThrow('sync');
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
  });
});

describe('SPEC rule 6: different ids are independent', () => {
  test('a slow event does not block another event', async () => {
    const slow = deferred();
    const handler = vi.fn((event: { id: string }) =>
      event.id === 'slow' ? slow.promise : Promise.resolve()
    );
    const process = createProcessor(handler);

    const slowCall = process({ id: 'slow' });
    await expect(process({ id: 'fast' })).resolves.toBe('processed');

    slow.resolve();
    await expect(slowCall).resolves.toBe('processed');
  });

  test('a failing event does not affect another event', async () => {
    const handler = vi.fn(async (event: { id: string }) => {
      if (event.id === 'bad') throw new Error('bad');
    });
    const process = createProcessor(handler);

    await expect(process({ id: 'bad' })).rejects.toThrow('bad');
    await expect(process({ id: 'good' })).resolves.toBe('processed');
  });
});

describe('SPEC rule 7: each processor has its own state', () => {
  test('two processors from createProcessor do not share processed ids', async () => {
    const handlerA = vi.fn(async () => {});
    const handlerB = vi.fn(async () => {});
    const processA = createProcessor(handlerA);
    const processB = createProcessor(handlerB);

    await expect(processA({ id: 'evt_1' })).resolves.toBe('processed');
    await expect(processB({ id: 'evt_1' })).resolves.toBe('processed');
    expect(handlerA).toHaveBeenCalledTimes(1);
    expect(handlerB).toHaveBeenCalledTimes(1);
  });

  test('two processors do not share in-progress state', async () => {
    const gate = deferred();
    const handlerA = vi.fn(() => gate.promise);
    const handlerB = vi.fn(async () => {});
    const processA = createProcessor(handlerA);
    const processB = createProcessor(handlerB);

    const pending = processA({ id: 'evt_1' });
    await expect(processB({ id: 'evt_1' })).resolves.toBe('processed');
    gate.resolve();
    await expect(pending).resolves.toBe('processed');
    expect(handlerB).toHaveBeenCalledTimes(1);
  });
});
