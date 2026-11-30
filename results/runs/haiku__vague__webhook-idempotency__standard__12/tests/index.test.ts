import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

describe('createProcessor', () => {
  it('runs the handler and reports processed on first delivery', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith({ id: 'evt_1' });
  });

  it('reports duplicate and does not rerun the handler for a repeated id', async () => {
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

  it('rethrows the handler error and does not record the event', async () => {
    const boom = new Error('provider timeout');
    const handler = vi.fn()
      .mockRejectedValueOnce(boom)
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).rejects.toBe(boom);
    // Redelivery must run the handler again since the first attempt failed.
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('never answers success for an event whose handler failed', async () => {
    const handler = vi.fn(async () => {
      throw new Error('fail');
    });
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).rejects.toThrow('fail');
    await expect(process({ id: 'evt_1' })).rejects.toThrow('fail');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('handles synchronous handler throws as errors', async () => {
    const process = createProcessor(() => {
      throw new Error('sync boom');
    });

    await expect(process({ id: 'evt_1' })).rejects.toThrow('sync boom');
  });

  it('runs the handler once for concurrent deliveries of the same id', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const handler = vi.fn(async () => {
      await gate;
    });
    const process = createProcessor(handler);

    const first = process({ id: 'evt_1' });
    const second = process({ id: 'evt_1' });
    release();

    await expect(Promise.all([first, second])).resolves.toEqual([
      'processed',
      'duplicate',
    ]);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('propagates the error to concurrent callers when the in-flight attempt fails', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const handler = vi.fn()
      .mockImplementationOnce(async () => {
        await gate;
        throw new Error('fail once');
      })
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    const first = process({ id: 'evt_1' });
    const second = process({ id: 'evt_1' });
    release();

    await expect(first).rejects.toThrow('fail once');
    await expect(second).rejects.toThrow('fail once');
    // A later redelivery succeeds and runs the handler again.
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });
});
