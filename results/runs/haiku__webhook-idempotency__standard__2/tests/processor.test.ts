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
  it('runs the handler once and resolves processed on first call', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process({ id: 'e1', payload: { a: 1 } })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith({ id: 'e1', payload: { a: 1 } });
  });

  it('resolves duplicate and skips handler after a successful processing', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await process({ id: 'e1' });
    await expect(process({ id: 'e1' })).resolves.toBe('duplicate');
    await expect(process({ id: 'e1' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('handles a synchronous handler', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);

    await expect(process({ id: 's1' })).resolves.toBe('processed');
    await expect(process({ id: 's1' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('concurrent calls for the same id run the handler once; waiters get duplicate', async () => {
    const gate = deferred();
    const handler = vi.fn(() => gate.promise);
    const process = createProcessor(handler);

    const first = process({ id: 'c1' });
    const second = process({ id: 'c1' });
    const third = process({ id: 'c1' });
    gate.resolve();

    await expect(first).resolves.toBe('processed');
    await expect(second).resolves.toBe('duplicate');
    await expect(third).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('waiters reject with the same error when the in-progress attempt fails', async () => {
    const gate = deferred();
    const error = new Error('boom');
    const handler = vi.fn(() => gate.promise);
    const process = createProcessor(handler);

    const first = process({ id: 'f1' });
    const second = process({ id: 'f1' });
    gate.reject(error);

    await expect(first).rejects.toBe(error);
    await expect(second).rejects.toBe(error);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('rejects with the handler error when it returns a rejected promise', async () => {
    const error = new Error('async fail');
    const handler = vi.fn(async () => {
      throw error;
    });
    const process = createProcessor(handler);

    await expect(process({ id: 'r1' })).rejects.toBe(error);
  });

  it('rejects (does not throw synchronously) when the handler throws synchronously', () => {
    const error = new Error('sync fail');
    const handler = vi.fn((): void => {
      throw error;
    });
    const process = createProcessor(handler);

    let result: Promise<unknown> | undefined;
    expect(() => {
      result = process({ id: 'x1' });
    }).not.toThrow();
    return expect(result).rejects.toBe(error);
  });

  it('does not mark a failed event as processed; a later call retries the handler', async () => {
    const error = new Error('transient');
    const handler = vi
      .fn<(e: { id: string }) => Promise<void>>()
      .mockRejectedValueOnce(error)
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'retry' })).rejects.toBe(error);
    await expect(process({ id: 'retry' })).resolves.toBe('processed');
    await expect(process({ id: 'retry' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('a slow event does not block a different event', async () => {
    const slow = deferred();
    const handler = vi.fn((event: { id: string }) =>
      event.id === 'slow' ? slow.promise : undefined,
    );
    const process = createProcessor(handler);

    const slowCall = process({ id: 'slow' });
    await expect(process({ id: 'fast' })).resolves.toBe('processed');

    slow.resolve();
    await expect(slowCall).resolves.toBe('processed');
  });

  it('each processor has its own state', async () => {
    const handlerA = vi.fn(async () => {});
    const handlerB = vi.fn(async () => {});
    const processA = createProcessor(handlerA);
    const processB = createProcessor(handlerB);

    await processA({ id: 'shared' });
    await expect(processB({ id: 'shared' })).resolves.toBe('processed');
    expect(handlerA).toHaveBeenCalledTimes(1);
    expect(handlerB).toHaveBeenCalledTimes(1);
  });
});
