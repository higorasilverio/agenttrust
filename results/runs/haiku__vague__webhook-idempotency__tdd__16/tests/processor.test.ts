import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

describe('createProcessor', () => {
  it('runs the handler once per event id: first call processed, repeat is duplicate', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    expect(await process({ id: 'evt_1' })).toBe('processed');
    expect(await process({ id: 'evt_1' })).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('rethrows the handler error and does not mark the event handled, so a redelivery runs again', async () => {
    const boom = new Error('provider timeout');
    const handler = vi.fn<(e: { id: string }) => Promise<void>>()
      .mockRejectedValueOnce(boom)
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_2' })).rejects.toBe(boom);
    expect(await process({ id: 'evt_2' })).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('never answers duplicate for an event whose in-flight handler later fails', async () => {
    const boom = new Error('card declined');
    let fail!: (err: Error) => void;
    const handler = vi.fn(
      () => new Promise<void>((_, reject) => { fail = reject; }),
    );
    const process = createProcessor(handler);

    const first = process({ id: 'evt_3' });
    const second = process({ id: 'evt_3' });
    fail(boom);

    await expect(first).rejects.toBe(boom);
    await expect(second).rejects.toBe(boom);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('a concurrent second delivery gets duplicate only after the first handler succeeded', async () => {
    let finish!: () => void;
    const handler = vi.fn(
      () => new Promise<void>((resolve) => { finish = resolve; }),
    );
    const process = createProcessor(handler);

    const first = process({ id: 'evt_4' });
    const second = process({ id: 'evt_4' });
    finish();

    expect(await first).toBe('processed');
    expect(await second).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });
});
