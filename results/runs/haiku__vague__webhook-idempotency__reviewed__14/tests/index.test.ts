import { describe, it, expect, vi } from 'vitest';
import { createProcessor, type WebhookEvent } from '../src/index';

const event = (id: string): WebhookEvent => ({ id, payload: { n: 1 } });

describe('createProcessor', () => {
  it('runs the handler and returns "processed" on first delivery', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process(event('evt_1'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith(event('evt_1'));
  });

  it('returns "duplicate" and does not re-run the handler for a repeated id', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await process(event('evt_1'));
    await expect(process(event('evt_1'))).resolves.toBe('duplicate');
    await expect(process(event('evt_1'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('treats different ids independently', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);

    await expect(process(event('a'))).resolves.toBe('processed');
    await expect(process(event('b'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('supports synchronous handlers', async () => {
    const handler = vi.fn(() => undefined);
    const process = createProcessor(handler);

    await expect(process(event('sync'))).resolves.toBe('processed');
  });

  it('propagates the handler error to the caller', async () => {
    const boom = new Error('provider down');
    const process = createProcessor(async () => {
      throw boom;
    });

    await expect(process(event('evt_fail'))).rejects.toBe(boom);
  });

  it('propagates a synchronous handler throw as a rejection', async () => {
    const boom = new Error('sync boom');
    const process = createProcessor(() => {
      throw boom;
    });

    await expect(process(event('evt_sync_fail'))).rejects.toBe(boom);
  });

  it('retries a failed event: the redelivery runs the handler again and can succeed', async () => {
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('transient'))
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process(event('evt_retry'))).rejects.toThrow('transient');
    await expect(process(event('evt_retry'))).resolves.toBe('processed');
    await expect(process(event('evt_retry'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('never reports success for an event whose handler failed', async () => {
    const process = createProcessor(async () => {
      throw new Error('nope');
    });

    for (let i = 0; i < 3; i++) {
      await expect(process(event('evt_always_fail'))).rejects.toThrow('nope');
    }
  });

  it('runs the handler only once for concurrent deliveries of the same id', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const handler = vi.fn(async () => {
      await gate;
    });
    const process = createProcessor(handler);

    const first = process(event('evt_concurrent'));
    const second = process(event('evt_concurrent'));
    release();

    await expect(Promise.all([first, second])).resolves.toEqual(['processed', 'duplicate']);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('when a concurrent first attempt fails, the waiting delivery retries and gets the real outcome', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const handler = vi
      .fn<() => Promise<void>>()
      .mockImplementationOnce(async () => {
        await gate;
        throw new Error('first attempt failed');
      })
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    const first = process(event('evt_race'));
    const second = process(event('evt_race'));
    release();

    await expect(first).rejects.toThrow('first attempt failed');
    await expect(second).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('keeps separate processors independent of each other', async () => {
    const h1 = vi.fn(async () => {});
    const h2 = vi.fn(async () => {});
    const p1 = createProcessor(h1);
    const p2 = createProcessor(h2);

    await p1(event('same'));
    await expect(p2(event('same'))).resolves.toBe('processed');
    expect(h1).toHaveBeenCalledTimes(1);
    expect(h2).toHaveBeenCalledTimes(1);
  });
});
