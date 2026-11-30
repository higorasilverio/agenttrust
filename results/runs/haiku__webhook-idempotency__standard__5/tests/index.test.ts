import { describe, it, expect, vi } from 'vitest';
import { createProcessor, type WebhookEvent } from '../src/index';

function deferred<T = void>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const ev = (id: string): WebhookEvent => ({ id, payload: { id } });

describe('createProcessor', () => {
  it('runs the handler once and resolves processed on first call', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    await expect(process(ev('a'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith(ev('a'));
  });

  it('returns duplicate for a sequential repeat after success without rerunning', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    await process(ev('a'));
    await expect(process(ev('a'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('concurrent call waits for in-progress success and resolves duplicate', async () => {
    const gate = deferred();
    const handler = vi.fn(() => gate.promise);
    const process = createProcessor(handler);

    const first = process(ev('a'));
    const second = process(ev('a'));
    gate.resolve();

    await expect(first).resolves.toBe('processed');
    await expect(second).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('concurrent call rejects with the same error when in-progress attempt fails', async () => {
    const gate = deferred();
    const err = new Error('boom');
    const handler = vi.fn(() => gate.promise);
    const process = createProcessor(handler);

    const first = process(ev('a'));
    const second = process(ev('a'));
    gate.reject(err);

    await expect(first).rejects.toBe(err);
    await expect(second).rejects.toBe(err);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('rejects with the handler error when handler returns a rejected promise', async () => {
    const err = new Error('async fail');
    const process = createProcessor(async () => {
      throw err;
    });
    await expect(process(ev('a'))).rejects.toBe(err);
  });

  it('treats a synchronous throw as a rejection and does not throw synchronously', async () => {
    const err = new Error('sync fail');
    const process = createProcessor(() => {
      throw err;
    });
    let result: Promise<unknown> | undefined;
    expect(() => {
      result = process(ev('a'));
    }).not.toThrow();
    await expect(result).rejects.toBe(err);
  });

  it('does not mark a failed event as processed; a later call reruns the handler', async () => {
    const handler = vi
      .fn<(e: WebhookEvent) => Promise<void>>()
      .mockRejectedValueOnce(new Error('first fails'))
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process(ev('a'))).rejects.toThrow('first fails');
    await expect(process(ev('a'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
    await expect(process(ev('a'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('retries after a synchronous throw, with a fresh attempt', async () => {
    const handler = vi
      .fn<(e: WebhookEvent) => Promise<void> | void>()
      .mockImplementationOnce(() => {
        throw new Error('sync');
      })
      .mockImplementationOnce(() => {});
    const process = createProcessor(handler);

    await expect(process(ev('a'))).rejects.toThrow('sync');
    await expect(process(ev('a'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('does not let a slow event block a different event', async () => {
    const slow = deferred();
    const handler = vi.fn((e: WebhookEvent) => (e.id === 'slow' ? slow.promise : undefined));
    const process = createProcessor(handler);

    const slowCall = process(ev('slow'));
    await expect(process(ev('fast'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledWith(ev('fast'));

    slow.resolve();
    await expect(slowCall).resolves.toBe('processed');
  });

  it('keeps state per processor instance', async () => {
    const handlerA = vi.fn(async () => {});
    const handlerB = vi.fn(async () => {});
    const processA = createProcessor(handlerA);
    const processB = createProcessor(handlerB);

    await processA(ev('same'));
    await expect(processB(ev('same'))).resolves.toBe('processed');
    expect(handlerB).toHaveBeenCalledTimes(1);
    await expect(processA(ev('same'))).resolves.toBe('duplicate');
  });

  it('runs the handler with the exact event object', async () => {
    const handler = vi.fn(async (_e: WebhookEvent) => {});
    const process = createProcessor(handler);
    const event = { id: 'x', payload: { amount: 42 } };
    await process(event);
    expect(handler.mock.calls[0][0]).toBe(event);
  });
});
