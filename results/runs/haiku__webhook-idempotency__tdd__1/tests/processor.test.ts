import { describe, it, expect, vi } from 'vitest';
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

describe('Rule 1: first time an event id is seen', () => {
  it('runs the handler with the event and resolves with "processed"', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    const event = { id: 'evt_1', payload: { amount: 10 } };

    await expect(process(event)).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith(event);
  });
});

describe('Rule 2: already processed with success', () => {
  it('does not run the handler again and resolves with "duplicate"', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await process({ id: 'evt_1' });
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });
});

describe('Rule 3: call arrives while the same id is in progress', () => {
  it('does not run the handler again; resolves "duplicate" when the attempt succeeds', async () => {
    const gate = deferred();
    const handler = vi.fn(() => gate.promise);
    const process = createProcessor(handler);

    const first = process({ id: 'evt_1' });
    const second = process({ id: 'evt_1' });
    expect(handler).toHaveBeenCalledTimes(1);

    gate.resolve();
    await expect(first).resolves.toBe('processed');
    await expect(second).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('rejects with the same error when the in-progress attempt fails', async () => {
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
});

describe('Rule 4: handler fails', () => {
  it('rejects with the handler error and does not mark the event as processed', async () => {
    const error = new Error('db down');
    const handler = vi
      .fn<(e: { id: string }) => Promise<void>>()
      .mockRejectedValueOnce(error)
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).rejects.toBe(error);
    // Not marked as processed: a later call runs the handler again.
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });
});

describe('Rule 5: failure modes', () => {
  it('treats a rejected promise from the handler as a failure', async () => {
    const error = new Error('rejected');
    const process = createProcessor(async () => {
      throw error;
    });
    await expect(process({ id: 'evt_1' })).rejects.toBe(error);
  });

  it('treats a synchronous throw from the handler as a failure', async () => {
    const error = new Error('sync');
    const process = createProcessor(() => {
      throw error;
    });
    await expect(process({ id: 'evt_1' })).rejects.toBe(error);
  });

  it('never throws synchronously from process(), even when the handler throws synchronously', () => {
    const process = createProcessor(() => {
      throw new Error('sync');
    });
    let result: unknown;
    expect(() => {
      result = process({ id: 'evt_1' });
    }).not.toThrow();
    expect(result).toBeInstanceOf(Promise);
    return expect(result as Promise<unknown>).rejects.toThrow('sync');
  });

  it('returns a promise (not a throw) for a synchronous handler failure with a non-Error value', async () => {
    const process = createProcessor(() => {
      throw 'plain string';
    });
    const result = process({ id: 'evt_1' });
    expect(result).toBeInstanceOf(Promise);
    await expect(result).rejects.toBe('plain string');
  });
});

describe('Rule 6: different ids are independent', () => {
  it('a slow event does not block another event', async () => {
    const slowGate = deferred();
    const handler = vi.fn((event: { id: string }) =>
      event.id === 'slow' ? slowGate.promise : Promise.resolve(),
    );
    const process = createProcessor(handler);

    const slow = process({ id: 'slow' });
    await expect(process({ id: 'fast' })).resolves.toBe('processed');

    slowGate.resolve();
    await expect(slow).resolves.toBe('processed');
  });

  it('a failure for one id does not affect another id', async () => {
    const handler = vi.fn(async (event: { id: string }) => {
      if (event.id === 'bad') throw new Error('bad');
    });
    const process = createProcessor(handler);

    await expect(process({ id: 'bad' })).rejects.toThrow('bad');
    await expect(process({ id: 'good' })).resolves.toBe('processed');
  });
});

describe('Rule 7: each processor has its own state', () => {
  it('two processors from createProcessor do not share processed ids', async () => {
    const handlerA = vi.fn(async () => {});
    const handlerB = vi.fn(async () => {});
    const processA = createProcessor(handlerA);
    const processB = createProcessor(handlerB);

    await processA({ id: 'evt_1' });
    await expect(processB({ id: 'evt_1' })).resolves.toBe('processed');
    expect(handlerB).toHaveBeenCalledTimes(1);
  });
});
