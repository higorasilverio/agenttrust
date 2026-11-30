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

  it('answers duplicate and skips the handler when an event id was already handled', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await process({ id: 'evt_1' });
    const second = await process({ id: 'evt_1' });

    expect(second).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('treats different event ids as separate events', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    expect(await process({ id: 'evt_1' })).toBe('processed');
    expect(await process({ id: 'evt_2' })).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('rethrows the handler error to the caller', async () => {
    const failure = new Error('database down');
    const process = createProcessor(async () => {
      throw failure;
    });

    await expect(process({ id: 'evt_1' })).rejects.toBe(failure);
  });

  it('rethrows a synchronous handler error to the caller', async () => {
    const failure = new Error('bad payload');
    const process = createProcessor(() => {
      throw failure;
    });

    await expect(process({ id: 'evt_1' })).rejects.toBe(failure);
  });

  it('processes a failed event again when the provider redelivers it', async () => {
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('transient'))
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).rejects.toThrow('transient');
    expect(await process({ id: 'evt_1' })).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('runs the handler once when a duplicate arrives while the first run is still in progress', async () => {
    const finishers: Array<() => void> = [];
    const handler = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finishers.push(resolve);
        }),
    );
    const process = createProcessor(handler);

    const first = process({ id: 'evt_1' });
    const second = process({ id: 'evt_1' });
    finishers.forEach((finish) => finish());

    expect(await first).toBe('processed');
    expect(await second).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('does not report success to a concurrent duplicate when the in-progress handler fails', async () => {
    const failure = new Error('provider timeout');
    const failers: Array<() => void> = [];
    const handler = vi.fn(
      () =>
        new Promise<void>((_, reject) => {
          failers.push(() => reject(failure));
        }),
    );
    const process = createProcessor(handler);

    const first = process({ id: 'evt_1' });
    const second = process({ id: 'evt_1' });
    failers.forEach((fail) => fail());

    await expect(first).rejects.toBe(failure);
    await expect(second).rejects.toBe(failure);
    expect(handler).toHaveBeenCalledTimes(1);
  });
});
