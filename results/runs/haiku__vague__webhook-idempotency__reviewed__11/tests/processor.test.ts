import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

describe('createProcessor', () => {
  it('runs the handler and answers processed for a new event', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1', payload: { amount: 10 } })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith({ id: 'evt_1', payload: { amount: 10 } });
  });

  it('answers duplicate and does not rerun the handler for an already handled event', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);

    await process({ id: 'evt_1' });
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('treats different event ids independently', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process({ id: 'a' })).resolves.toBe('processed');
    await expect(process({ id: 'b' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('accepts a synchronous handler', async () => {
    const handler = vi.fn((): void => {});
    const process = createProcessor(handler);

    await expect(process({ id: 'sync' })).resolves.toBe('processed');
    await expect(process({ id: 'sync' })).resolves.toBe('duplicate');
  });

  it('rethrows the handler error for an async failure', async () => {
    const boom = new Error('provider timeout');
    const process = createProcessor(async () => {
      throw boom;
    });

    await expect(process({ id: 'evt_fail' })).rejects.toBe(boom);
  });

  it('rethrows the handler error for a synchronous failure', async () => {
    const boom = new Error('sync boom');
    const process = createProcessor(() => {
      throw boom;
    });

    await expect(process({ id: 'evt_sync_fail' })).rejects.toBe(boom);
  });

  it('runs the handler again on redelivery after a failure, and then dedupes', async () => {
    const boom = new Error('transient');
    const handler = vi
      .fn<(e: { id: string }) => Promise<void>>()
      .mockRejectedValueOnce(boom)
      .mockResolvedValue(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_retry' })).rejects.toBe(boom);
    await expect(process({ id: 'evt_retry' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_retry' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('never answers success for an event whose handler failed', async () => {
    const process = createProcessor(async () => {
      throw new Error('nope');
    });

    const results = await Promise.allSettled([
      process({ id: 'evt_never' }),
      process({ id: 'evt_never' }),
    ]);
    for (const r of results) {
      expect(r.status).toBe('rejected');
    }
  });

  it('runs the handler only once for concurrent deliveries of the same event', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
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

  it('gives concurrent duplicates the error when the in-flight run fails, then allows a retry', async () => {
    const boom = new Error('fail in flight');
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const handler = vi
      .fn<(e: { id: string }) => Promise<void>>()
      .mockImplementationOnce(async () => {
        await gate;
        throw boom;
      })
      .mockResolvedValue(undefined);
    const process = createProcessor(handler);

    const first = process({ id: 'evt_inflight_fail' });
    const second = process({ id: 'evt_inflight_fail' });
    release();

    await expect(first).rejects.toBe(boom);
    await expect(second).rejects.toBe(boom);
    await expect(process({ id: 'evt_inflight_fail' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });
});
