import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

describe('createProcessor', () => {
  it('runs the handler and returns processed on first delivery', async () => {
    const handler = vi.fn();
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith({ id: 'evt_1' });
  });

  it('returns duplicate and skips the handler on redelivery of a successful event', async () => {
    const handler = vi.fn();
    const process = createProcessor(handler);

    await process({ id: 'evt_1' });
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('treats different event ids independently', async () => {
    const handler = vi.fn();
    const process = createProcessor(handler);

    await expect(process({ id: 'a' })).resolves.toBe('processed');
    await expect(process({ id: 'b' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('rethrows the handler error to the caller when it fails', async () => {
    const boom = new Error('card declined');
    const process = createProcessor(() => {
      throw boom;
    });

    await expect(process({ id: 'evt_1' })).rejects.toBe(boom);
  });

  it('rethrows the error when an async handler rejects', async () => {
    const boom = new Error('network down');
    const process = createProcessor(async () => {
      throw boom;
    });

    await expect(process({ id: 'evt_1' })).rejects.toBe(boom);
  });

  it('re-runs the handler when a failed event is redelivered', async () => {
    const handler = vi
      .fn()
      .mockRejectedValueOnce(new Error('transient'))
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).rejects.toThrow('transient');
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('never answers success for an event whose handler failed', async () => {
    const process = createProcessor(async () => {
      throw new Error('fail');
    });

    for (let i = 0; i < 3; i++) {
      await expect(process({ id: 'evt_1' })).rejects.toThrow('fail');
    }
  });

  it('runs the handler only once for concurrent deliveries of the same event', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const handler = vi.fn(() => gate);
    const process = createProcessor(handler);

    const first = process({ id: 'evt_1' });
    const second = process({ id: 'evt_1' });
    release();

    await expect(Promise.all([first, second])).resolves.toEqual(['processed', 'duplicate']);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('propagates the failure to concurrent deliveries when the in-flight handler fails', async () => {
    const boom = new Error('fail once');
    let reject!: (e: Error) => void;
    const gate = new Promise<void>((_, rej) => (reject = rej));
    const process = createProcessor(() => gate);

    const first = process({ id: 'evt_1' });
    const second = process({ id: 'evt_1' });
    reject(boom);

    await expect(first).rejects.toBe(boom);
    await expect(second).rejects.toBe(boom);
  });

  it('does not run the handler twice when the event payload differs but id matches', async () => {
    const handler = vi.fn();
    const process = createProcessor(handler);

    await process({ id: 'evt_1', payload: { amount: 10 } });
    await expect(process({ id: 'evt_1', payload: { amount: 20 } })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });
});
