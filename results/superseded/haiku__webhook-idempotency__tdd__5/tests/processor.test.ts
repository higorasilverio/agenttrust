import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

function deferred<T = void>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('createProcessor', () => {
  // Rule 1
  it('runs the handler with the event the first time and resolves processed', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    const event = { id: 'evt_1', payload: { amount: 10 } };

    await expect(process(event)).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith(event);
  });

  // Rule 2
  it('does not run the handler again after success and resolves duplicate', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await process({ id: 'evt_1' });
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  // Rule 3 (success branch)
  it('a concurrent call waits for the in-progress attempt and resolves duplicate when it succeeds', async () => {
    const gate = deferred();
    const handler = vi.fn(() => gate.promise);
    const process = createProcessor(handler);

    const first = process({ id: 'evt_1' });
    const second = process({ id: 'evt_1' });

    gate.resolve();

    await expect(first).resolves.toBe('processed');
    await expect(second).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  // Rule 3 (failure branch)
  it('a concurrent call rejects with the same error when the in-progress attempt fails', async () => {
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

  // Rule 4
  it('rejects with the handler error on failure and runs the handler again on a later call', async () => {
    const error = new Error('temporary');
    const handler = vi
      .fn<(event: { id: string }) => Promise<void>>()
      .mockRejectedValueOnce(error)
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).rejects.toBe(error);
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  // Rule 5 (async rejection)
  it('treats a rejected promise from the handler as a failure', async () => {
    const error = new Error('async failure');
    const process = createProcessor(async () => {
      throw error;
    });

    await expect(process({ id: 'evt_1' })).rejects.toBe(error);
  });

  // Rule 5 (synchronous throw)
  it('treats a synchronous throw from the handler as a rejection, not a sync throw', async () => {
    const error = new Error('sync failure');
    const process = createProcessor(() => {
      throw error;
    });

    let result: Promise<unknown> | undefined;
    expect(() => {
      result = process({ id: 'evt_1' });
    }).not.toThrow();
    expect(result).toBeInstanceOf(Promise);
    await expect(result).rejects.toBe(error);
  });

  // Rule 6
  it('a slow event does not block a different event id', async () => {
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

  // Rule 7
  it('each processor has its own state', async () => {
    const handlerA = vi.fn(async () => {});
    const handlerB = vi.fn(async () => {});
    const processA = createProcessor(handlerA);
    const processB = createProcessor(handlerB);

    await processA({ id: 'evt_1' });
    await expect(processB({ id: 'evt_1' })).resolves.toBe('processed');
    expect(handlerB).toHaveBeenCalledTimes(1);
  });
});
