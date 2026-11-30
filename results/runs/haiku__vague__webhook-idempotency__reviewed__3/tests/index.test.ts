import { describe, it, expect, vi } from 'vitest';
import { createProcessor, type WebhookEvent } from '../src/index';

function deferred() {
  let resolve!: () => void;
  let reject!: (err: unknown) => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('createProcessor', () => {
  it('runs the handler and returns processed for a new event', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    const event: WebhookEvent = { id: 'evt_1', payload: { amount: 10 } };

    await expect(process(event)).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith(event);
  });

  it('returns duplicate and does not rerun the handler for an already handled event', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await process({ id: 'evt_1' });
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('treats different event ids independently', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);

    await expect(process({ id: 'a' })).resolves.toBe('processed');
    await expect(process({ id: 'b' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('supports a synchronous handler', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);

    await expect(process({ id: 'sync' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('rejects with the handler error when the handler fails', async () => {
    const boom = new Error('charge failed');
    const process = createProcessor(async () => {
      throw boom;
    });

    await expect(process({ id: 'evt_fail' })).rejects.toBe(boom);
  });

  it('rejects with the error when a synchronous handler throws', async () => {
    const boom = new Error('sync boom');
    const process = createProcessor(() => {
      throw boom;
    });

    await expect(process({ id: 'evt_sync_fail' })).rejects.toBe(boom);
  });

  it('runs the handler again on redelivery after a failure', async () => {
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('temporary'))
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_retry' })).rejects.toThrow('temporary');
    await expect(process({ id: 'evt_retry' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_retry' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('never reports success for an event whose handler failed', async () => {
    const process = createProcessor(async () => {
      throw new Error('nope');
    });

    await expect(process({ id: 'evt_never' })).rejects.toThrow('nope');
    await expect(process({ id: 'evt_never' })).rejects.toThrow('nope');
  });

  it('runs the handler only once for concurrent deliveries of the same event', async () => {
    const gate = deferred();
    const handler = vi.fn(() => gate.promise);
    const process = createProcessor(handler);

    const first = process({ id: 'evt_concurrent' });
    const second = process({ id: 'evt_concurrent' });
    gate.resolve();

    await expect(first).resolves.toBe('processed');
    await expect(second).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('propagates a failure to concurrent deliveries and allows a later retry', async () => {
    const gate = deferred();
    const handler = vi
      .fn<() => Promise<void>>()
      .mockImplementationOnce(() => gate.promise)
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    const first = process({ id: 'evt_conc_fail' });
    const second = process({ id: 'evt_conc_fail' });
    gate.reject(new Error('down'));

    await expect(first).rejects.toThrow('down');
    await expect(second).rejects.toThrow('down');
    await expect(process({ id: 'evt_conc_fail' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });
});
