import { describe, it, expect, vi } from 'vitest';
import { createProcessor, type WebhookEvent } from '../src/index';

const event = (id: string): WebhookEvent => ({ id, payload: { id } });

describe('createProcessor', () => {
  it('runs the handler and reports processed for a new event', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process(event('evt_1'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith(event('evt_1'));
  });

  it('reports duplicate and does not rerun the handler for an already handled event', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await process(event('evt_1'));
    await expect(process(event('evt_1'))).resolves.toBe('duplicate');
    await expect(process(event('evt_1'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('processes different event ids independently', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);

    await expect(process(event('a'))).resolves.toBe('processed');
    await expect(process(event('b'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('accepts a synchronous handler', async () => {
    const handler = vi.fn(() => undefined);
    const process = createProcessor(handler);

    await expect(process(event('sync'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('rethrows the handler error to the caller', async () => {
    const boom = new Error('boom');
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

  it('lets a failed event be processed again on redelivery', async () => {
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

  it('runs the handler once for concurrent deliveries of the same event', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const handler = vi.fn(async () => {
      await gate;
    });
    const process = createProcessor(handler);

    const first = process(event('evt_conc'));
    const second = process(event('evt_conc'));
    release();

    const results = await Promise.all([first, second]);
    expect(results.sort()).toEqual(['duplicate', 'processed']);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('gives every concurrent caller the error when the in-flight handler fails', async () => {
    const boom = new Error('concurrent boom');
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const handler = vi.fn(async () => {
      await gate;
      throw boom;
    });
    const process = createProcessor(handler);

    const first = process(event('evt_conc_fail'));
    const second = process(event('evt_conc_fail'));
    release();

    await expect(first).rejects.toBe(boom);
    await expect(second).rejects.toBe(boom);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('never reports success for an event whose handler failed, even when it was called in parallel', async () => {
    const handler = vi.fn(async () => {
      throw new Error('nope');
    });
    const process = createProcessor(handler);

    const results = await Promise.allSettled([
      process(event('evt_x')),
      process(event('evt_x')),
    ]);
    for (const r of results) {
      expect(r.status).toBe('rejected');
    }
  });
});
