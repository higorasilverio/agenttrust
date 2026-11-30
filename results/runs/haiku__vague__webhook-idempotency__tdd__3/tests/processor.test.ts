import { describe, it, expect, vi } from 'vitest';
import { createProcessor, type WebhookEvent } from '../src/index';

const event = (id: string): WebhookEvent => ({ id, payload: { id } });

function deferred() {
  let resolve!: () => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = () => res();
    reject = rej;
  });
  return { promise, resolve, reject };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

describe('createProcessor', () => {
  // Requirement: the handler runs and the answer is 'processed' for a new event.
  it('runs the handler and answers processed for a new event', async () => {
    const handler = vi.fn(async () => {});
    const processEvent = createProcessor(handler);

    await expect(processEvent(event('evt_1'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith(event('evt_1'));
  });

  // Requirement: the handler runs once per event id; repeats answer 'duplicate'.
  it('answers duplicate and does not rerun the handler for an already handled event', async () => {
    const handler = vi.fn(async () => {});
    const processEvent = createProcessor(handler);

    await processEvent(event('evt_1'));
    await expect(processEvent(event('evt_1'))).resolves.toBe('duplicate');
    await expect(processEvent(event('evt_1'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  // Requirement: "once per event id" means distinct ids are each processed.
  it('processes different event ids independently', async () => {
    const handler = vi.fn(async () => {});
    const processEvent = createProcessor(handler);

    await expect(processEvent(event('evt_1'))).resolves.toBe('processed');
    await expect(processEvent(event('evt_2'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  // Requirement: the Handler type allows a synchronous handler.
  it('accepts a synchronous handler', async () => {
    const handler = vi.fn(() => {});
    const processEvent = createProcessor(handler);

    await expect(processEvent(event('evt_sync'))).resolves.toBe('processed');
    await expect(processEvent(event('evt_sync'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  // Requirement: if the handler fails, the caller gets the handler's error.
  it('rejects with the same error when the handler fails', async () => {
    const boom = new Error('provider timeout');
    const processEvent = createProcessor(async () => {
      throw boom;
    });

    await expect(processEvent(event('evt_fail'))).rejects.toBe(boom);
  });

  // Requirement: a synchronous throw must also surface as the handler's error, not crash the caller.
  it('rejects with the same error when the handler throws synchronously', async () => {
    const boom = new Error('sync failure');
    const processEvent = createProcessor(() => {
      throw boom;
    });

    await expect(processEvent(event('evt_sync_fail'))).rejects.toBe(boom);
  });

  // Requirement: a failed event must be processable again when the provider redelivers it.
  it('processes a failed event again on redelivery and answers processed', async () => {
    const handler = vi
      .fn<(e: WebhookEvent) => Promise<void>>()
      .mockRejectedValueOnce(new Error('first attempt fails'))
      .mockResolvedValueOnce(undefined);
    const processEvent = createProcessor(handler);

    await expect(processEvent(event('evt_retry'))).rejects.toThrow('first attempt fails');
    await expect(processEvent(event('evt_retry'))).resolves.toBe('processed');
    await expect(processEvent(event('evt_retry'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  // Requirement: never answer success for an event whose handler did not succeed,
  // including a concurrent delivery that arrives while the handler is still running.
  it('gives a concurrent duplicate the error, not a success, when the handler fails', async () => {
    const gate = deferred();
    const boom = new Error('card processor down');
    const handler = vi.fn(async () => {
      await gate.promise;
      throw boom;
    });
    const processEvent = createProcessor(handler);

    const first = processEvent(event('evt_concurrent_fail'));
    const second = processEvent(event('evt_concurrent_fail'));
    gate.reject(boom);

    await expect(first).rejects.toBe(boom);
    await expect(second).rejects.toBe(boom);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  // Requirement: a concurrent duplicate must not answer until the handler has succeeded.
  it('makes a concurrent duplicate wait for the in-flight handler before answering duplicate', async () => {
    const gate = deferred();
    const handler = vi.fn(async () => {
      await gate.promise;
    });
    const processEvent = createProcessor(handler);

    const first = processEvent(event('evt_concurrent_ok'));
    const second = processEvent(event('evt_concurrent_ok'));

    let secondSettled = false;
    second.then(() => {
      secondSettled = true;
    });
    await flush();
    expect(secondSettled).toBe(false);

    gate.resolve();

    await expect(first).resolves.toBe('processed');
    await expect(second).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  // Requirement: state is per processor; two processors do not share the set of handled ids.
  it('keeps separate state for each processor', async () => {
    const handlerA = vi.fn(async () => {});
    const handlerB = vi.fn(async () => {});
    const processA = createProcessor(handlerA);
    const processB = createProcessor(handlerB);

    await expect(processA(event('evt_shared'))).resolves.toBe('processed');
    await expect(processB(event('evt_shared'))).resolves.toBe('processed');
    expect(handlerA).toHaveBeenCalledTimes(1);
    expect(handlerB).toHaveBeenCalledTimes(1);
  });
});
