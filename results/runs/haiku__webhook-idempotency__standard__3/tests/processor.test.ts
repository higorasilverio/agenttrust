import { describe, it, expect, vi } from 'vitest';
import { createProcessor, type WebhookEvent } from '../src/index';

const ev = (id: string): WebhookEvent => ({ id, payload: { id } });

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

    await expect(process(ev('a'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith(ev('a'));
  });

  it('returns duplicate without running the handler after a successful run', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await process(ev('a'));
    await expect(process(ev('a'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('rejects with the handler error when it returns a rejected promise, and does not mark processed', async () => {
    const err = new Error('boom');
    const handler = vi.fn().mockRejectedValueOnce(err).mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process(ev('a'))).rejects.toBe(err);
    // Not marked as processed: a later call runs the handler again.
    await expect(process(ev('a'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('treats a synchronous throw as a failure and returns a rejected promise without throwing', async () => {
    const err = new Error('sync');
    const handler = vi.fn(() => {
      throw err;
    });
    const process = createProcessor(handler);

    let result: Promise<unknown> | undefined;
    expect(() => {
      result = process(ev('a'));
    }).not.toThrow();
    await expect(result).rejects.toBe(err);
  });

  it('a synchronous throw does not mark the event as processed', async () => {
    const handler = vi
      .fn<(e: WebhookEvent) => void>()
      .mockImplementationOnce(() => {
        throw new Error('sync');
      })
      .mockImplementationOnce(() => {});
    const process = createProcessor(handler);

    await expect(process(ev('a'))).rejects.toThrow('sync');
    await expect(process(ev('a'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('concurrent calls for the same id run the handler once; the waiters get duplicate', async () => {
    const gate = deferred();
    const handler = vi.fn(() => gate.promise);
    const process = createProcessor(handler);

    const first = process(ev('a'));
    const second = process(ev('a'));
    const third = process(ev('a'));
    gate.resolve();

    await expect(first).resolves.toBe('processed');
    await expect(second).resolves.toBe('duplicate');
    await expect(third).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('concurrent waiters reject with the same error when the in-progress attempt fails', async () => {
    const gate = deferred();
    const err = new Error('fail in flight');
    const handler = vi.fn(() => gate.promise);
    const process = createProcessor(handler);

    const first = process(ev('a'));
    const second = process(ev('a'));
    gate.reject(err);

    await expect(first).rejects.toBe(err);
    await expect(second).rejects.toBe(err);
    expect(handler).toHaveBeenCalledTimes(1);

    // After the failure, a new call runs the handler again.
    handler.mockImplementationOnce(async () => {});
    await expect(process(ev('a'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('different ids are independent: a slow event does not block another', async () => {
    const slow = deferred();
    const handler = vi.fn((e: WebhookEvent) => (e.id === 'slow' ? slow.promise : undefined));
    const process = createProcessor(handler);

    const slowCall = process(ev('slow'));
    await expect(process(ev('fast'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledWith(ev('fast'));

    slow.resolve();
    await expect(slowCall).resolves.toBe('processed');
  });

  it('each processor has its own state', async () => {
    const handlerA = vi.fn(async () => {});
    const handlerB = vi.fn(async () => {});
    const processA = createProcessor(handlerA);
    const processB = createProcessor(handlerB);

    await processA(ev('a'));
    await expect(processB(ev('a'))).resolves.toBe('processed');
    expect(handlerB).toHaveBeenCalledTimes(1);
    await expect(processA(ev('a'))).resolves.toBe('duplicate');
  });

  it('accepts a handler that returns void synchronously', async () => {
    const handler = vi.fn(() => undefined);
    const process = createProcessor(handler);

    await expect(process(ev('a'))).resolves.toBe('processed');
    await expect(process(ev('a'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });
});
