import { describe, it, expect, vi } from 'vitest';
import { createProcessor, type WebhookEvent } from '../src/index';

function deferred() {
  let resolve!: () => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('createProcessor', () => {
  it('runs the handler and answers processed for a new event', async () => {
    const handler = vi.fn();
    const process = createProcessor(handler);
    const event: WebhookEvent = { id: 'evt_1', payload: { amount: 10 } };

    await expect(process(event)).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith(event);
  });

  it('answers duplicate and does not rerun the handler for an already handled event', async () => {
    const handler = vi.fn();
    const process = createProcessor(handler);

    await process({ id: 'evt_1' });
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('treats different event ids independently', async () => {
    const handler = vi.fn();
    const process = createProcessor(handler);

    await expect(process({ id: 'a' })).resolves.toBe('processed');
    await expect(process({ id: 'b' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('rethrows the handler error and does not answer processed', async () => {
    const boom = new Error('db down');
    const process = createProcessor(() => {
      throw boom;
    });

    await expect(process({ id: 'evt_1' })).rejects.toBe(boom);
  });

  it('rethrows the handler error for an async handler rejection', async () => {
    const boom = new Error('timeout');
    const process = createProcessor(async () => {
      throw boom;
    });

    await expect(process({ id: 'evt_1' })).rejects.toBe(boom);
  });

  it('reruns the handler when a redelivery follows a failure', async () => {
    const handler = vi
      .fn<(e: WebhookEvent) => void>()
      .mockImplementationOnce(() => {
        throw new Error('transient');
      })
      .mockImplementationOnce(() => undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).rejects.toThrow('transient');
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('runs the handler once when the same event arrives concurrently', async () => {
    const gate = deferred();
    const handler = vi.fn(() => gate.promise);
    const process = createProcessor(handler);

    const first = process({ id: 'evt_1' });
    const second = process({ id: 'evt_1' });
    gate.resolve();

    await expect(Promise.all([first, second])).resolves.toEqual([
      'processed',
      'duplicate',
    ]);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('gives a concurrent duplicate the error when the in-flight handler fails', async () => {
    const gate = deferred();
    const boom = new Error('card service error');
    const handler = vi.fn(() => gate.promise);
    const process = createProcessor(handler);

    const first = process({ id: 'evt_1' });
    const second = process({ id: 'evt_1' });
    gate.reject(boom);

    await expect(first).rejects.toBe(boom);
    await expect(second).rejects.toBe(boom);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('never answers processed while the handler is still running', async () => {
    const gate = deferred();
    const process = createProcessor(() => gate.promise);

    let settled = false;
    const pending = process({ id: 'evt_1' }).then((r) => {
      settled = true;
      return r;
    });
    await new Promise((r) => setTimeout(r, 10));
    expect(settled).toBe(false);

    gate.resolve();
    await expect(pending).resolves.toBe('processed');
  });
});
