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
  it('runs the handler and answers processed on first delivery', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process(event('evt_1'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith(event('evt_1'));
  });

  it('answers duplicate and does not rerun the handler for a repeated id', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await process(event('evt_1'));
    await expect(process(event('evt_1'))).resolves.toBe('duplicate');
    await expect(process(event('evt_1'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('treats different ids independently', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process(event('a'))).resolves.toBe('processed');
    await expect(process(event('b'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('accepts a synchronous handler', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);

    await expect(process(event('sync'))).resolves.toBe('processed');
    await expect(process(event('sync'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('rethrows the handler error to the caller when it fails', async () => {
    const boom = new Error('provider down');
    const process = createProcessor(async () => {
      throw boom;
    });

    await expect(process(event('evt_fail'))).rejects.toBe(boom);
  });

  it('rethrows a synchronous handler error as a rejection', async () => {
    const boom = new Error('sync boom');
    const process = createProcessor(() => {
      throw boom;
    });

    await expect(process(event('evt_sync_fail'))).rejects.toBe(boom);
  });

  it('reruns the handler when a redelivery follows a failure', async () => {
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

  it('never answers success for an event whose handler failed', async () => {
    const process = createProcessor(async () => {
      throw new Error('nope');
    });

    const results = await Promise.allSettled([
      process(event('evt_x')),
      process(event('evt_x')),
    ]);
    for (const r of results) {
      expect(r.status).toBe('rejected');
    }
  });

  it('runs the handler once when duplicates arrive concurrently', async () => {
    const gate = deferred();
    const handler = vi.fn(() => gate.promise);
    const process = createProcessor(handler);

    const first = process(event('evt_c'));
    const second = process(event('evt_c'));
    const third = process(event('evt_c'));
    gate.resolve();

    await expect(Promise.all([first, second, third])).resolves.toEqual([
      'processed',
      'duplicate',
      'duplicate',
    ]);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('propagates a failure to concurrent duplicates, not a success answer', async () => {
    const gate = deferred();
    const boom = new Error('late failure');
    const handler = vi.fn(() => gate.promise);
    const process = createProcessor(handler);

    const first = process(event('evt_cf'));
    const second = process(event('evt_cf'));
    gate.reject(boom);

    await expect(first).rejects.toBe(boom);
    await expect(second).rejects.toBe(boom);
    // The failed run is forgotten, so a later redelivery can succeed.
    handler.mockImplementationOnce(async () => {});
    await expect(process(event('evt_cf'))).resolves.toBe('processed');
  });

  it('passes the event to the handler unchanged', async () => {
    const handler = vi.fn(async (_e: WebhookEvent) => {});
    const process = createProcessor(handler);
    const e: WebhookEvent = { id: 'evt_p', payload: { amount: 100 } };

    await process(e);
    expect(handler.mock.calls[0][0]).toBe(e);
  });
});
