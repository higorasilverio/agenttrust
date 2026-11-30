import { describe, it, expect, vi } from 'vitest';
import { createProcessor, type WebhookEvent } from '../src/index';

const event = (id: string): WebhookEvent => ({ id, payload: { id } });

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
  it('runs the handler and answers "processed" for a new event', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process(event('evt_1'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith(event('evt_1'));
  });

  it('answers "duplicate" and does not re-run the handler for an already handled event', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await process(event('evt_1'));
    await expect(process(event('evt_1'))).resolves.toBe('duplicate');
    await expect(process(event('evt_1'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('tracks each event id independently', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);

    await expect(process(event('a'))).resolves.toBe('processed');
    await expect(process(event('b'))).resolves.toBe('processed');
    await expect(process(event('a'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('supports synchronous handlers', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);

    await expect(process(event('sync'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('propagates the handler error to the caller when the handler rejects', async () => {
    const boom = new Error('db down');
    const process = createProcessor(async () => {
      throw boom;
    });

    await expect(process(event('evt_fail'))).rejects.toBe(boom);
  });

  it('propagates the error when a synchronous handler throws', async () => {
    const boom = new Error('sync boom');
    const process = createProcessor(() => {
      throw boom;
    });

    await expect(process(event('evt_sync_fail'))).rejects.toBe(boom);
  });

  it('re-runs the handler when a failed event is redelivered, then marks it handled', async () => {
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('transient'))
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process(event('evt_retry'))).rejects.toThrow('transient');
    await expect(process(event('evt_retry'))).resolves.toBe('processed');
    await expect(process(event('evt_retry'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('never answers success for an event whose handler failed, even with concurrent calls', async () => {
    const gate = deferred();
    const boom = new Error('gateway timeout');
    const handler = vi.fn(async () => {
      await gate.promise;
      throw boom;
    });
    const process = createProcessor(handler);

    const first = process(event('evt_concurrent_fail'));
    const second = process(event('evt_concurrent_fail'));
    gate.resolve();

    await expect(first).rejects.toBe(boom);
    await expect(second).rejects.toBe(boom);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('runs the handler only once for concurrent deliveries of a successful event', async () => {
    const gate = deferred();
    const handler = vi.fn(async () => {
      await gate.promise;
    });
    const process = createProcessor(handler);

    const first = process(event('evt_concurrent_ok'));
    const second = process(event('evt_concurrent_ok'));
    const third = process(event('evt_concurrent_ok'));
    gate.resolve();

    await expect(Promise.all([first, second, third])).resolves.toEqual([
      'processed',
      'duplicate',
      'duplicate',
    ]);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('does not let a concurrent duplicate succeed while the handler is still running', async () => {
    const gate = deferred();
    const process = createProcessor(async () => {
      await gate.promise;
    });

    let secondSettled = false;
    const first = process(event('evt_pending'));
    const second = process(event('evt_pending')).finally(() => {
      secondSettled = true;
    });

    await new Promise((r) => setTimeout(r, 10));
    expect(secondSettled).toBe(false);

    gate.resolve();
    await expect(first).resolves.toBe('processed');
    await expect(second).resolves.toBe('duplicate');
  });
});
