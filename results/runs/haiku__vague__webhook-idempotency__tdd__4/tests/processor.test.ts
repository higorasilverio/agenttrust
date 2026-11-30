import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

describe('createProcessor', () => {
  it('runs the handler for a new event and answers "processed"', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    const result = await process({ id: 'evt_1', payload: { amount: 100 } });

    expect(result).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith({ id: 'evt_1', payload: { amount: 100 } });
  });

  it('answers "duplicate" and skips the handler when the event was already handled', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await process({ id: 'evt_1' });
    const second = await process({ id: 'evt_1' });

    expect(second).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('treats different event ids independently', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    expect(await process({ id: 'evt_1' })).toBe('processed');
    expect(await process({ id: 'evt_2' })).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('rejects with the handler error and does not mark the event handled, so a retry runs it', async () => {
    const failure = new Error('provider timeout');
    const handler = vi
      .fn<(event: { id: string }) => Promise<void>>()
      .mockRejectedValueOnce(failure)
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_3' })).rejects.toBe(failure);
    expect(await process({ id: 'evt_3' })).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('does not run the handler twice for a redelivery that arrives while the first is in flight', async () => {
    const pending: Array<() => void> = [];
    const handler = vi.fn(
      () => new Promise<void>((resolve) => { pending.push(resolve); }),
    );
    const process = createProcessor(handler);

    const first = process({ id: 'evt_5' });
    const second = process({ id: 'evt_5' });
    await Promise.resolve();
    pending.forEach((resolve) => resolve());

    expect(await first).toBe('processed');
    expect(await second).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('gives a concurrent redelivery the same error when the in-flight handler fails, never a success', async () => {
    const failure = new Error('db down');
    const pending: Array<(e: Error) => void> = [];
    const handler = vi.fn(
      () => new Promise<void>((_, reject) => { pending.push(reject); }),
    );
    const process = createProcessor(handler);

    const first = process({ id: 'evt_6' });
    const second = process({ id: 'evt_6' });
    await Promise.resolve();
    pending.forEach((reject) => reject(failure));

    await expect(first).rejects.toBe(failure);
    await expect(second).rejects.toBe(failure);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('propagates a synchronous handler throw as a rejection', async () => {
    const failure = new Error('bad payload');
    const process = createProcessor(() => {
      throw failure;
    });

    await expect(process({ id: 'evt_4' })).rejects.toBe(failure);
  });
});
