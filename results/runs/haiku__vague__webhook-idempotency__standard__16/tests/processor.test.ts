import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

describe('createProcessor', () => {
  it('runs the handler and returns processed for a new event', async () => {
    const handler = vi.fn().mockResolvedValue(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith({ id: 'evt_1' });
  });

  it('returns duplicate and does not rerun the handler for a repeated event id', async () => {
    const handler = vi.fn();
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('handles different event ids independently', async () => {
    const handler = vi.fn();
    const process = createProcessor(handler);

    await expect(process({ id: 'a' })).resolves.toBe('processed');
    await expect(process({ id: 'b' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('supports synchronous handlers', async () => {
    const handler = vi.fn();
    const process = createProcessor(handler);

    await expect(process({ id: 'sync' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('rejects with the handler error when the handler fails', async () => {
    const boom = new Error('boom');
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

  it('reruns the handler when a failed event is redelivered, and never reports success for the failure', async () => {
    const boom = new Error('temporary');
    const handler = vi
      .fn()
      .mockRejectedValueOnce(boom)
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_retry' })).rejects.toBe(boom);
    await expect(process({ id: 'evt_retry' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_retry' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('does not report duplicate for a concurrent redelivery whose first run failed', async () => {
    const boom = new Error('fail once');
    let calls = 0;
    const handler = vi.fn(async () => {
      calls++;
      await new Promise((r) => setTimeout(r, 10));
      if (calls === 1) throw boom;
    });
    const process = createProcessor(handler);

    const first = process({ id: 'evt_concurrent' });
    const second = process({ id: 'evt_concurrent' });

    await expect(first).rejects.toBe(boom);
    await expect(second).rejects.toBe(boom);
    // After the failure, a further delivery is processed normally.
    await expect(process({ id: 'evt_concurrent' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('runs the handler only once for concurrent deliveries that succeed', async () => {
    const handler = vi.fn(async () => {
      await new Promise((r) => setTimeout(r, 10));
    });
    const process = createProcessor(handler);

    const results = await Promise.all([
      process({ id: 'evt_par' }),
      process({ id: 'evt_par' }),
      process({ id: 'evt_par' }),
    ]);

    expect(handler).toHaveBeenCalledTimes(1);
    expect(results.filter((r) => r === 'processed')).toHaveLength(1);
    expect(results.filter((r) => r === 'duplicate')).toHaveLength(2);
  });
});
