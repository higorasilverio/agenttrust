import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

describe('createProcessor', () => {
  it('runs the handler for a new event and answers processed', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    const result = await process({ id: 'evt_1' });

    expect(result).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith({ id: 'evt_1' });
  });

  it('answers duplicate and skips the handler for an already handled event id', async () => {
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

  it('rethrows the handler error and does not mark the event as handled', async () => {
    const failure = new Error('db down');
    const handler = vi
      .fn<(event: { id: string }) => Promise<void>>()
      .mockRejectedValueOnce(failure)
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).rejects.toBe(failure);

    // Provider redelivers the same event: it must be processed, not reported as duplicate.
    expect(await process({ id: 'evt_1' })).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('runs the handler once for overlapping deliveries and only answers duplicate after success', async () => {
    let finish!: () => void;
    const gate = new Promise<void>((resolve) => (finish = resolve));
    const handler = vi.fn(async () => {
      await gate;
    });
    const process = createProcessor(handler);

    const first = process({ id: 'evt_1' });
    const second = process({ id: 'evt_1' });
    finish();

    expect(await first).toBe('processed');
    expect(await second).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('does not answer duplicate for an overlapping delivery whose handler failed', async () => {
    const failure = new Error('charge failed');
    let fail!: () => void;
    const gate = new Promise<void>((_, reject) => (fail = () => reject(failure)));
    const handler = vi
      .fn<(event: { id: string }) => Promise<void>>()
      .mockImplementationOnce(() => gate)
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    const first = process({ id: 'evt_1' });
    const second = process({ id: 'evt_1' });
    fail();

    await expect(first).rejects.toBe(failure);
    await expect(second).rejects.toBe(failure);
    expect(await process({ id: 'evt_1' })).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('reports a synchronously throwing handler as a rejection with the same error', async () => {
    const failure = new Error('bad payload');
    const handler = vi.fn((): void => {
      throw failure;
    });
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).rejects.toBe(failure);
  });
});
