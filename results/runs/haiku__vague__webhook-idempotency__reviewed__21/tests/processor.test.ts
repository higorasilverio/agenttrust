import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

describe('createProcessor', () => {
  it('runs the handler once and answers processed, then duplicate', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    expect(await process({ id: 'evt_1' })).toBe('processed');
    expect(await process({ id: 'evt_1' })).toBe('duplicate');
    expect(await process({ id: 'evt_1' })).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('tracks event ids independently', async () => {
    const handler = vi.fn();
    const process = createProcessor(handler);

    expect(await process({ id: 'a' })).toBe('processed');
    expect(await process({ id: 'b' })).toBe('processed');
    expect(await process({ id: 'a' })).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('passes the event to the handler', async () => {
    const handler = vi.fn();
    const process = createProcessor(handler);
    const event = { id: 'evt_2', payload: { amount: 10 } };

    await process(event);
    expect(handler).toHaveBeenCalledWith(event);
  });

  it('supports a synchronous handler', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);

    expect(await process({ id: 'sync' })).toBe('processed');
    expect(await process({ id: 'sync' })).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('rejects with the handler error when the handler fails', async () => {
    const boom = new Error('db down');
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
      .mockRejectedValueOnce(new Error('transient'))
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_retry' })).rejects.toThrow('transient');
    expect(await process({ id: 'evt_retry' })).toBe('processed');
    expect(await process({ id: 'evt_retry' })).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('never answers success for an event whose handler failed', async () => {
    const process = createProcessor(async () => {
      throw new Error('nope');
    });

    await expect(process({ id: 'evt_never' })).rejects.toThrow('nope');
    await expect(process({ id: 'evt_never' })).rejects.toThrow('nope');
  });

  it('runs the handler only once for concurrent deliveries of the same event', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const handler = vi.fn(async () => {
      await gate;
    });
    const process = createProcessor(handler);

    const first = process({ id: 'evt_concurrent' });
    const second = process({ id: 'evt_concurrent' });
    release();

    const results = await Promise.all([first, second]);
    expect(results.sort()).toEqual(['duplicate', 'processed']);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('gives a concurrent duplicate the error when the in-flight run fails', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const boom = new Error('in-flight failure');
    const process = createProcessor(async () => {
      await gate;
      throw boom;
    });

    const first = process({ id: 'evt_inflight_fail' });
    const second = process({ id: 'evt_inflight_fail' });
    release();

    await expect(first).rejects.toBe(boom);
    await expect(second).rejects.toBe(boom);
  });

  it('creates independent processors with separate state', async () => {
    const handlerA = vi.fn();
    const handlerB = vi.fn();
    const processA = createProcessor(handlerA);
    const processB = createProcessor(handlerB);

    expect(await processA({ id: 'shared' })).toBe('processed');
    expect(await processB({ id: 'shared' })).toBe('processed');
    expect(handlerA).toHaveBeenCalledTimes(1);
    expect(handlerB).toHaveBeenCalledTimes(1);
  });
});
