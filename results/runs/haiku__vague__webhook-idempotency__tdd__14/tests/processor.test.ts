import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

describe('createProcessor', () => {
  it('runs the handler once per event id: first call is processed, repeat is duplicate', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    const first = await process({ id: 'evt_1' });
    const second = await process({ id: 'evt_1' });

    expect(first).toBe('processed');
    expect(second).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('rethrows the handler error and lets a redelivered event be processed again', async () => {
    const boom = new Error('provider timeout');
    const handler = vi
      .fn<(e: { id: string }) => Promise<void>>()
      .mockRejectedValueOnce(boom)
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_2' })).rejects.toBe(boom);
    await expect(process({ id: 'evt_2' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('does not run the handler twice for concurrent deliveries of the same event', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const handler = vi.fn(async () => {
      await gate;
    });
    const process = createProcessor(handler);

    const a = process({ id: 'evt_3' });
    const b = process({ id: 'evt_3' });
    release();

    const results = await Promise.all([a, b]);
    expect(handler).toHaveBeenCalledTimes(1);
    expect(results.sort()).toEqual(['duplicate', 'processed']);
  });

  it('never answers success for a concurrent delivery whose first attempt failed', async () => {
    const boom = new Error('db down');
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const handler = vi.fn(async () => {
      await gate;
      throw boom;
    });
    const process = createProcessor(handler);

    const a = process({ id: 'evt_4' });
    const b = process({ id: 'evt_4' });
    release();

    const settled = await Promise.allSettled([a, b]);
    for (const r of settled) {
      expect(r.status).toBe('rejected');
    }
  });
});
