import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

describe('createProcessor', () => {
  it('runs the handler and returns processed for a new event', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    const result = await process({ id: 'evt_1', payload: { amount: 10 } });

    expect(result).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith({ id: 'evt_1', payload: { amount: 10 } });
  });

  it('returns duplicate and does not rerun the handler for an already handled event', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);

    expect(await process({ id: 'evt_1' })).toBe('processed');
    expect(await process({ id: 'evt_1' })).toBe('duplicate');
    expect(await process({ id: 'evt_1' })).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('treats different event ids independently', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);

    expect(await process({ id: 'a' })).toBe('processed');
    expect(await process({ id: 'b' })).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('propagates the handler error to the caller', async () => {
    const boom = new Error('provider down');
    const process = createProcessor(async () => {
      throw boom;
    });

    await expect(process({ id: 'evt_1' })).rejects.toBe(boom);
  });

  it('propagates a synchronous handler error to the caller', async () => {
    const boom = new Error('sync failure');
    const process = createProcessor(() => {
      throw boom;
    });

    await expect(process({ id: 'evt_1' })).rejects.toBe(boom);
  });

  it('retries a failed event on redelivery and only then reports processed', async () => {
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('transient'))
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).rejects.toThrow('transient');
    expect(await process({ id: 'evt_1' })).toBe('processed');
    expect(await process({ id: 'evt_1' })).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('never reports success for an event whose handler failed, even when delivered concurrently', async () => {
    let fail!: (err: Error) => void;
    const handler = vi.fn(
      () =>
        new Promise<void>((_resolve, reject) => {
          fail = reject;
        }),
    );
    const process = createProcessor(handler);

    const first = process({ id: 'evt_1' });
    const second = process({ id: 'evt_1' });
    fail(new Error('handler failed'));

    await expect(first).rejects.toThrow('handler failed');
    await expect(second).rejects.toThrow('handler failed');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('returns duplicate to a concurrent delivery when the first attempt succeeds', async () => {
    let finish!: () => void;
    const handler = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    const process = createProcessor(handler);

    const first = process({ id: 'evt_1' });
    const second = process({ id: 'evt_1' });
    finish();

    expect(await first).toBe('processed');
    expect(await second).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });
});
