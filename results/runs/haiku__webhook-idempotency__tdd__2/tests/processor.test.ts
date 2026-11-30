import { describe, it, expect, vi } from 'vitest';
import { createProcessor, type WebhookEvent, type Handler } from '../src/index';

function deferred<T = void>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const event = (id: string): WebhookEvent => ({ id, payload: { id } });

describe('createProcessor', () => {
  // Rule 1
  it('runs the handler on first sight of an event and resolves with processed', async () => {
    const handler = vi.fn<Handler>(() => {});
    const process = createProcessor(handler);
    const e = event('evt_1');

    await expect(process(e)).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith(e);
  });

  // Rule 2
  it('resolves with duplicate and skips the handler after a successful processing', async () => {
    const handler = vi.fn<Handler>(async () => {});
    const process = createProcessor(handler);

    await process(event('evt_1'));
    await expect(process(event('evt_1'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  // Rule 3 (success branch)
  it('makes a concurrent call wait for the in-progress attempt and resolve duplicate when it succeeds', async () => {
    const gate = deferred();
    const handler = vi.fn<Handler>(() => gate.promise);
    const process = createProcessor(handler);

    const first = process(event('evt_1'));
    const second = process(event('evt_1'));

    expect(handler).toHaveBeenCalledTimes(1);
    gate.resolve();

    await expect(first).resolves.toBe('processed');
    await expect(second).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  // Rule 3 (failure branch)
  it('makes a concurrent call reject with the same error when the in-progress attempt fails', async () => {
    const gate = deferred();
    const error = new Error('boom');
    const handler = vi.fn<Handler>(() => gate.promise);
    const process = createProcessor(handler);

    const first = process(event('evt_1'));
    const second = process(event('evt_1'));

    gate.reject(error);

    await expect(first).rejects.toBe(error);
    await expect(second).rejects.toBe(error);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  // Rule 4
  it('rejects with the handler error and runs the handler again on a later call', async () => {
    const error = new Error('transient');
    const handler = vi
      .fn<Handler>()
      .mockRejectedValueOnce(error)
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process(event('evt_1'))).rejects.toBe(error);
    await expect(process(event('evt_1'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  // Rule 5 (async rejection)
  it('treats a rejected promise from the handler as a failure', async () => {
    const error = new Error('async failure');
    const process = createProcessor(async () => {
      throw error;
    });

    await expect(process(event('evt_1'))).rejects.toBe(error);
  });

  // Rule 5 (synchronous throw)
  it('never throws synchronously; a synchronous handler throw becomes a rejection', async () => {
    const error = new Error('sync failure');
    const handler: Handler = () => {
      throw error;
    };
    const process = createProcessor(handler);

    let returned: Promise<unknown> | undefined;
    expect(() => {
      returned = process(event('evt_1'));
    }).not.toThrow();
    await expect(returned).rejects.toBe(error);
  });

  // Rule 6
  it('does not let a slow event block a different event', async () => {
    const slowGate = deferred();
    const handler = vi.fn<Handler>((e: WebhookEvent) =>
      e.id === 'slow' ? slowGate.promise : undefined,
    );
    const process = createProcessor(handler);

    const slow = process(event('slow'));
    await expect(process(event('fast'))).resolves.toBe('processed');

    slowGate.resolve();
    await expect(slow).resolves.toBe('processed');
  });

  // Rule 7
  it('keeps state separate between processors', async () => {
    const handlerA = vi.fn<Handler>(async () => {});
    const handlerB = vi.fn<Handler>(async () => {});
    const processA = createProcessor(handlerA);
    const processB = createProcessor(handlerB);

    await processA(event('evt_1'));
    await expect(processB(event('evt_1'))).resolves.toBe('processed');

    expect(handlerA).toHaveBeenCalledTimes(1);
    expect(handlerB).toHaveBeenCalledTimes(1);
  });
});
