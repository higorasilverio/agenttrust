import { describe, it, expect, vi } from 'vitest';
import { createProcessor, type WebhookEvent } from '../src/index';

const event = (id: string): WebhookEvent => ({ id, payload: { id } });

describe('createProcessor', () => {
  it('runs the handler and answers processed on first delivery', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process(event('evt_1'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith(event('evt_1'));
  });

  it('answers duplicate and does not rerun the handler for a repeated id', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);

    await expect(process(event('evt_1'))).resolves.toBe('processed');
    await expect(process(event('evt_1'))).resolves.toBe('duplicate');
    await expect(process(event('evt_1'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('handles different event ids independently', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process(event('a'))).resolves.toBe('processed');
    await expect(process(event('b'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('propagates the handler error to the caller', async () => {
    const boom = new Error('card declined');
    const process = createProcessor(async () => {
      throw boom;
    });

    await expect(process(event('evt_1'))).rejects.toBe(boom);
  });

  it('propagates a synchronous handler throw as a rejection', async () => {
    const boom = new Error('sync failure');
    const process = createProcessor(() => {
      throw boom;
    });

    await expect(process(event('evt_1'))).rejects.toBe(boom);
  });

  it('reprocesses an event after its handler failed (redelivery)', async () => {
    const handler = vi
      .fn<(e: WebhookEvent) => Promise<void>>()
      .mockRejectedValueOnce(new Error('temporary'))
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process(event('evt_1'))).rejects.toThrow('temporary');
    await expect(process(event('evt_1'))).resolves.toBe('processed');
    await expect(process(event('evt_1'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('never answers success for an event whose handler failed', async () => {
    const process = createProcessor(async () => {
      throw new Error('nope');
    });

    const results = await Promise.allSettled([
      process(event('evt_1')),
      process(event('evt_1')),
    ]);
    for (const r of results) {
      expect(r.status).toBe('rejected');
    }
  });

  it('runs the handler only once for concurrent deliveries of the same id', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const handler = vi.fn(async () => {
      await gate;
    });
    const process = createProcessor(handler);

    const first = process(event('evt_1'));
    const second = process(event('evt_1'));
    const third = process(event('evt_1'));
    release();

    await expect(Promise.all([first, second, third])).resolves.toEqual([
      'processed',
      'duplicate',
      'duplicate',
    ]);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('concurrent duplicates of a failing run all receive the error, then a retry can succeed', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const handler = vi
      .fn<(e: WebhookEvent) => Promise<void>>()
      .mockImplementationOnce(async () => {
        await gate;
        throw new Error('fail once');
      })
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    const first = process(event('evt_1'));
    const second = process(event('evt_1'));
    release();

    const results = await Promise.allSettled([first, second]);
    expect(results.every((r) => r.status === 'rejected')).toBe(true);

    await expect(process(event('evt_1'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('gives each processor its own state', async () => {
    const handler = vi.fn(async () => {});
    const p1 = createProcessor(handler);
    const p2 = createProcessor(handler);

    await expect(p1(event('evt_1'))).resolves.toBe('processed');
    await expect(p2(event('evt_1'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });
});
