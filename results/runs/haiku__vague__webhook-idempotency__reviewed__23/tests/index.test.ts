import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

describe('createProcessor', () => {
  it('runs the handler and returns processed for a new event', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith({ id: 'evt_1' });
  });

  it('returns duplicate and does not rerun the handler for a repeated id', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);

    await process({ id: 'evt_1' });
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('treats different ids independently', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);

    await expect(process({ id: 'a' })).resolves.toBe('processed');
    await expect(process({ id: 'b' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('supports synchronous handlers', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);
    await expect(process({ id: 'sync' })).resolves.toBe('processed');
  });

  it('rethrows the handler error to the caller', async () => {
    const boom = new Error('boom');
    const process = createProcessor(async () => {
      throw boom;
    });
    await expect(process({ id: 'evt_1' })).rejects.toBe(boom);
  });

  it('rethrows synchronous handler errors as rejections', async () => {
    const boom = new Error('sync boom');
    const process = createProcessor(() => {
      throw boom;
    });
    await expect(process({ id: 'evt_1' })).rejects.toBe(boom);
  });

  it('reprocesses a failed event when it is redelivered', async () => {
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('transient'))
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).rejects.toThrow('transient');
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('never returns a success answer for a failed handler, even when called concurrently', async () => {
    let fail = true;
    const handler = vi.fn(async () => {
      await new Promise((r) => setTimeout(r, 10));
      if (fail) throw new Error('down');
    });
    const process = createProcessor(handler);

    const results = await Promise.allSettled([
      process({ id: 'evt_1' }),
      process({ id: 'evt_1' }),
    ]);
    expect(results.every((r) => r.status === 'rejected')).toBe(true);
    expect(handler).toHaveBeenCalledTimes(1);

    // Redelivery after the failure runs the handler again.
    fail = false;
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('runs the handler only once for concurrent deliveries of a successful event', async () => {
    const handler = vi.fn(async () => {
      await new Promise((r) => setTimeout(r, 10));
    });
    const process = createProcessor(handler);

    const results = await Promise.all([
      process({ id: 'evt_1' }),
      process({ id: 'evt_1' }),
      process({ id: 'evt_1' }),
    ]);
    expect(handler).toHaveBeenCalledTimes(1);
    expect(results.filter((r) => r === 'processed')).toHaveLength(1);
    expect(results.filter((r) => r === 'duplicate')).toHaveLength(2);
  });
});
