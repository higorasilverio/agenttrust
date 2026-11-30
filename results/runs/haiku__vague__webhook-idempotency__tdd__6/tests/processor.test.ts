import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

describe('createProcessor', () => {
  it('runs the handler for a new event and answers processed', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    const result = await process({ id: 'evt_1', payload: { amount: 10 } });

    expect(result).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith({ id: 'evt_1', payload: { amount: 10 } });
  });

  it('answers duplicate and skips the handler for an already handled event id', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await process({ id: 'evt_2' });
    const second = await process({ id: 'evt_2' });

    expect(second).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('rejects with the handler error and does not mark the event handled, so a redelivery runs again', async () => {
    const failure = new Error('provider timeout');
    const handler = vi
      .fn<(event: { id: string }) => Promise<void>>()
      .mockRejectedValueOnce(failure)
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_3' })).rejects.toBe(failure);
    const retry = await process({ id: 'evt_3' });

    expect(retry).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('runs the handler once when the same event id arrives again while the first run is still in progress', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const handler = vi.fn(async () => {
      await gate;
    });
    const process = createProcessor(handler);

    const first = process({ id: 'evt_5' });
    const second = process({ id: 'evt_5' });
    release();

    await expect(Promise.all([first, second])).resolves.toEqual(['processed', 'duplicate']);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('gives a concurrent duplicate the handler error when the in-progress run fails', async () => {
    let fail!: (error: Error) => void;
    const gate = new Promise<void>((_resolve, reject) => {
      fail = reject;
    });
    const handler = vi.fn(async () => {
      await gate;
    });
    const process = createProcessor(handler);
    const failure = new Error('provider 500');

    const first = process({ id: 'evt_6' });
    const second = process({ id: 'evt_6' });
    fail(failure);

    await expect(first).rejects.toBe(failure);
    await expect(second).rejects.toBe(failure);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('rejects with the error when the handler throws synchronously', async () => {
    const failure = new Error('bad payload');
    const process = createProcessor(() => {
      throw failure;
    });

    await expect(process({ id: 'evt_4' })).rejects.toBe(failure);
  });
});
