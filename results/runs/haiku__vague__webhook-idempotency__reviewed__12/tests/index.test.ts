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

  it('returns duplicate and skips the handler for an already handled event', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);

    await process({ id: 'evt_1' });
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('tracks each event id independently', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);

    await expect(process({ id: 'a' })).resolves.toBe('processed');
    await expect(process({ id: 'b' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('supports a synchronous handler', async () => {
    const handler = vi.fn((): void => {});
    const process = createProcessor(handler);

    await expect(process({ id: 'sync' })).resolves.toBe('processed');
    await expect(process({ id: 'sync' })).resolves.toBe('duplicate');
  });

  it('rethrows the handler error to the caller when it fails', async () => {
    const err = new Error('provider down');
    const process = createProcessor(async () => {
      throw err;
    });

    await expect(process({ id: 'evt_fail' })).rejects.toBe(err);
  });

  it('rethrows synchronous handler errors as rejections', async () => {
    const err = new Error('sync boom');
    const process = createProcessor(() => {
      throw err;
    });

    await expect(process({ id: 'evt_sync_fail' })).rejects.toBe(err);
  });

  it('lets a failed event be processed again when the provider resends it', async () => {
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('transient'))
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_retry' })).rejects.toThrow('transient');
    await expect(process({ id: 'evt_retry' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_retry' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('never returns success for an event whose handler failed', async () => {
    const process = createProcessor(async () => {
      throw new Error('nope');
    });

    const results = await Promise.allSettled([
      process({ id: 'evt_x' }),
      process({ id: 'evt_x' }),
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

    const first = process({ id: 'evt_conc' });
    const second = process({ id: 'evt_conc' });
    release();

    await expect(first).resolves.toBe('processed');
    await expect(second).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('retries concurrent deliveries when the in-flight attempt fails', async () => {
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('first fails'))
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    const first = process({ id: 'evt_c2' });
    const second = process({ id: 'evt_c2' });

    await expect(first).rejects.toThrow('first fails');
    await expect(second).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });
});
