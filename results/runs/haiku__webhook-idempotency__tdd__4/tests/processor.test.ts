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

describe('createProcessor', () => {
  // Rule 1
  it('runs the handler the first time an event id is seen and resolves "processed"', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1', payload: { a: 1 } })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith({ id: 'evt_1', payload: { a: 1 } });
  });

  // Rule 2
  it('does not run the handler again for an already-processed event and resolves "duplicate"', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await process({ id: 'evt_1' });
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  // Rule 3
  it('concurrent call during an in-progress success waits and resolves "duplicate"', async () => {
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

  // Rule 3
  it('concurrent call during an in-progress failure rejects with the same error and does not re-run', async () => {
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
  it('rejects with the handler error when it fails and does not mark the event as processed', async () => {
    const error = new Error('handler failed');
    const handler = vi
      .fn<(e: unknown) => Promise<void>>()
      .mockRejectedValueOnce(error)
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).rejects.toBe(error);
    // A later call runs the handler again
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  // Rule 5
  it('treats a synchronous throw as a failure and returns a rejected promise without throwing synchronously', async () => {
    const error = new Error('sync boom');
    const handler = vi.fn(() => {
      throw error;
    });
    const process = createProcessor(handler);

    let promise: Promise<unknown> | undefined;
    expect(() => {
      promise = process({ id: 'evt_1' });
    }).not.toThrow();
    expect(promise).toBeInstanceOf(Promise);
    await expect(promise).rejects.toBe(error);
  });

  // Rule 5 (sync throw then retry)
  it('after a synchronous throw, a later call runs the handler again', async () => {
    const handler = vi
      .fn<(e: unknown) => void>()
      .mockImplementationOnce(() => {
        throw new Error('sync boom');
      })
      .mockImplementationOnce(() => {});
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).rejects.toThrow('sync boom');
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  // Rule 6
  it('a slow event does not block a different event', async () => {
    const slow = deferred();
    const handler = vi.fn(async (event: { id: string }) => {
      if (event.id === 'slow') await slow.promise;
    });
    const process = createProcessor(handler);

    const slowCall = process({ id: 'slow' });
    await expect(process({ id: 'fast' })).resolves.toBe('processed');

    slow.resolve();
    await expect(slowCall).resolves.toBe('processed');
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
