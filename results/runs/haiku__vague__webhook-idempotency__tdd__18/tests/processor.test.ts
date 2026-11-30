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

  it('answers duplicate and skips the handler when the same event id arrives again', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await process({ id: 'evt_1' });
    const second = await process({ id: 'evt_1' });

    expect(second).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('treats different event ids as independent events', async () => {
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

  it('runs the handler again when a failed event is redelivered', async () => {
    let attempts = 0;
    const handler = vi.fn(async () => {
      attempts += 1;
      if (attempts === 1) throw new Error('transient');
    });
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).rejects.toThrow('transient');
    const retry = await process({ id: 'evt_1' });

    expect(retry).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('never runs the handler twice for overlapping deliveries of the same event', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const handler = vi.fn(async () => {
      await gate;
    });
    const process = createProcessor(handler);

    const first = process({ id: 'evt_1' });
    const second = process({ id: 'evt_1' });
    release();

    expect(await first).toBe('processed');
    expect(await second).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('does not answer duplicate for an overlapping delivery whose first attempt failed', async () => {
    const failure = new Error('provider timeout');
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(failure)
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    const first = process({ id: 'evt_1' });
    const second = process({ id: 'evt_1' });

    await expect(first).rejects.toBe(failure);
    expect(await second).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });
});
