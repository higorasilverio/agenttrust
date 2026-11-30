import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

describe('createProcessor', () => {
  it('runs the handler and answers processed for a new event', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    const result = await process({ id: 'evt_1', payload: { amount: 10 } });

    expect(result).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith({ id: 'evt_1', payload: { amount: 10 } });
  });

  it('answers duplicate and does not rerun the handler for an already handled event id', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await process({ id: 'evt_1' });
    const second = await process({ id: 'evt_1' });

    expect(second).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('processes different event ids independently', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    expect(await process({ id: 'evt_1' })).toBe('processed');
    expect(await process({ id: 'evt_2' })).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('supports a synchronous handler', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);

    expect(await process({ id: 'evt_sync' })).toBe('processed');
    expect(await process({ id: 'evt_sync' })).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('rejects with the handler error when the handler fails', async () => {
    const boom = new Error('provider down');
    const process = createProcessor(async () => {
      throw boom;
    });

    await expect(process({ id: 'evt_fail' })).rejects.toBe(boom);
  });

  it('rejects with the handler error when a synchronous handler throws', async () => {
    const boom = new Error('sync boom');
    const process = createProcessor(() => {
      throw boom;
    });

    await expect(process({ id: 'evt_sync_fail' })).rejects.toBe(boom);
  });

  it('lets a failed event be processed again on redelivery', async () => {
    const boom = new Error('transient');
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(boom)
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_retry' })).rejects.toBe(boom);
    expect(await process({ id: 'evt_retry' })).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('never answers success for a failed event, even after repeated failures', async () => {
    const handler = vi.fn(async () => {
      throw new Error('still failing');
    });
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_bad' })).rejects.toThrow('still failing');
    await expect(process({ id: 'evt_bad' })).rejects.toThrow('still failing');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('does not run the handler twice for concurrent deliveries of the same event', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const handler = vi.fn(async () => {
      await gate;
    });
    const process = createProcessor(handler);

    const first = process({ id: 'evt_concurrent' });
    const second = process({ id: 'evt_concurrent' });
    release();

    expect(await first).toBe('processed');
    expect(await second).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('does not answer success to a concurrent duplicate while the first handler is failing', async () => {
    const boom = new Error('concurrent failure');
    let reject!: (e: unknown) => void;
    const gate = new Promise<void>((_, rej) => (reject = rej));
    const handler = vi.fn(async () => {
      await gate;
    });
    const process = createProcessor(handler);

    const first = process({ id: 'evt_concurrent_fail' });
    const second = process({ id: 'evt_concurrent_fail' });
    reject(boom);

    await expect(first).rejects.toBe(boom);
    await expect(second).rejects.toBe(boom);
  });
});
