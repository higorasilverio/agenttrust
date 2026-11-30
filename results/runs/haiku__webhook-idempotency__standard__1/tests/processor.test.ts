import { describe, it, expect, vi } from 'vitest';
import { createProcessor, type WebhookEvent } from '../src/index';

const ev = (id: string): WebhookEvent => ({ id });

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
  it('runs the handler once for a new event and resolves processed', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process(ev('a'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith(ev('a'));
  });

  it('returns duplicate without running the handler for an already-processed id', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await process(ev('a'));
    await expect(process(ev('a'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('shares one in-flight attempt: concurrent calls resolve duplicate after success', async () => {
    const d = deferred();
    const handler = vi.fn(() => d.promise);
    const process = createProcessor(handler);

    const first = process(ev('a'));
    const second = process(ev('a'));
    const third = process(ev('a'));
    d.resolve();

    await expect(first).resolves.toBe('processed');
    await expect(second).resolves.toBe('duplicate');
    await expect(third).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('concurrent waiters reject with the same error when the in-flight attempt fails', async () => {
    const d = deferred();
    const err = new Error('boom');
    const handler = vi.fn(() => d.promise);
    const process = createProcessor(handler);

    const first = process(ev('a'));
    const second = process(ev('a'));
    d.reject(err);

    await expect(first).rejects.toBe(err);
    await expect(second).rejects.toBe(err);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('rejects with the handler error and retries on a later call', async () => {
    const err = new Error('fail once');
    const handler = vi
      .fn<(e: WebhookEvent) => Promise<void>>()
      .mockRejectedValueOnce(err)
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process(ev('a'))).rejects.toBe(err);
    await expect(process(ev('a'))).resolves.toBe('processed');
    await expect(process(ev('a'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('treats a synchronous throw as a rejection and does not throw synchronously', async () => {
    const err = new Error('sync');
    const handler = vi.fn((): Promise<void> | void => {
      throw err;
    });
    const process = createProcessor(handler);

    let promise: Promise<unknown> | undefined;
    expect(() => {
      promise = process(ev('a'));
    }).not.toThrow();
    await expect(promise).rejects.toBe(err);

    // Not marked as processed: a later call retries.
    handler.mockImplementationOnce(() => {});
    await expect(process(ev('a'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('does not block a different event while a slow event is in progress', async () => {
    const slow = deferred();
    const handler = vi.fn((e: WebhookEvent) => (e.id === 'slow' ? slow.promise : undefined));
    const process = createProcessor(handler);

    const slowCall = process(ev('slow'));
    await expect(process(ev('fast'))).resolves.toBe('processed');

    slow.resolve();
    await expect(slowCall).resolves.toBe('processed');
  });

  it('keeps independent state per processor instance', async () => {
    const handlerA = vi.fn(async () => {});
    const handlerB = vi.fn(async () => {});
    const a = createProcessor(handlerA);
    const b = createProcessor(handlerB);

    await a(ev('x'));
    await expect(b(ev('x'))).resolves.toBe('processed');
    expect(handlerA).toHaveBeenCalledTimes(1);
    expect(handlerB).toHaveBeenCalledTimes(1);
  });

  it('passes the payload through to the handler', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    const event = { id: 'p', payload: { amount: 10 } };

    await process(event);
    expect(handler).toHaveBeenCalledWith(event);
  });
});
