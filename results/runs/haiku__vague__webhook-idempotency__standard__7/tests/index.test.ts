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

  it('returns duplicate and does not rerun the handler for an already handled event', async () => {
    const handler = vi.fn(() => {});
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

  it('propagates the handler error when it rejects', async () => {
    const err = new Error('boom');
    const process = createProcessor(async () => {
      throw err;
    });

    await expect(process({ id: 'evt_1' })).rejects.toBe(err);
  });

  it('propagates the error when the handler throws synchronously', async () => {
    const err = new Error('sync boom');
    const process = createProcessor(() => {
      throw err;
    });

    await expect(process({ id: 'evt_1' })).rejects.toBe(err);
  });

  it('allows a redelivery to succeed after a failure', async () => {
    const handler = vi
      .fn<(e: { id: string }) => void>()
      .mockImplementationOnce(() => {
        throw new Error('transient');
      })
      .mockImplementation(() => {});
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).rejects.toThrow('transient');
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('never reports success for an event whose handler failed', async () => {
    const process = createProcessor(async () => {
      throw new Error('fail');
    });

    for (let i = 0; i < 3; i++) {
      await expect(process({ id: 'evt_1' })).rejects.toThrow('fail');
    }
  });

  it('runs the handler only once for concurrent deliveries of the same event', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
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

  it('gives a concurrent duplicate the error when the in-flight attempt fails', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const err = new Error('in-flight fail');
    const process = createProcessor(async () => {
      await gate;
      throw err;
    });

    const first = process({ id: 'evt_1' });
    const second = process({ id: 'evt_1' });
    release();

    await expect(first).rejects.toBe(err);
    await expect(second).rejects.toBe(err);
  });
});
