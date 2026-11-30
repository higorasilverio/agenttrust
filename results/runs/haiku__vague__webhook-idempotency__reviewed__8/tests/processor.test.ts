import { describe, it, expect, vi } from 'vitest';
import { createProcessor, type WebhookEvent } from '../src/index';

const event = (id: string): WebhookEvent => ({ id, payload: { id } });

describe('createProcessor', () => {
  it('returns processed and runs the handler for a new event', async () => {
    const handler = vi.fn();
    const process = createProcessor(handler);

    await expect(process(event('evt_1'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith(event('evt_1'));
  });

  it('returns duplicate and does not rerun the handler for an already handled event', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await process(event('evt_1'));
    await expect(process(event('evt_1'))).resolves.toBe('duplicate');
    await expect(process(event('evt_1'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('tracks different event ids independently', async () => {
    const handler = vi.fn();
    const process = createProcessor(handler);

    await expect(process(event('a'))).resolves.toBe('processed');
    await expect(process(event('b'))).resolves.toBe('processed');
    await expect(process(event('a'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('runs the handler once when the same event arrives concurrently', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const handler = vi.fn(async () => {
      await gate;
    });
    const process = createProcessor(handler);

    const first = process(event('evt_1'));
    const second = process(event('evt_1'));
    release();

    await expect(Promise.all([first, second])).resolves.toEqual(['processed', 'duplicate']);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('propagates the handler error to the caller', async () => {
    const boom = new Error('provider db down');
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

  it('runs the handler again when the provider redelivers a failed event', async () => {
    const handler = vi
      .fn<(e: WebhookEvent) => Promise<void>>()
      .mockRejectedValueOnce(new Error('transient'))
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process(event('evt_1'))).rejects.toThrow('transient');
    await expect(process(event('evt_1'))).resolves.toBe('processed');
    await expect(process(event('evt_1'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('never reports success to a concurrent caller when the in-flight handler fails', async () => {
    let fail!: (err: Error) => void;
    const gate = new Promise<void>((_, rej) => (fail = rej));
    const handler = vi.fn(async () => {
      await gate;
    });
    const process = createProcessor(handler);

    const first = process(event('evt_1'));
    const second = process(event('evt_1'));
    fail(new Error('charge failed'));

    await expect(first).rejects.toThrow('charge failed');
    await expect(second).rejects.toThrow('charge failed');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('does not treat a failed event as handled, so a later retry succeeds', async () => {
    let attempts = 0;
    const process = createProcessor(async () => {
      attempts++;
      if (attempts === 1) throw new Error('first try fails');
    });

    await expect(process(event('evt_1'))).rejects.toThrow('first try fails');
    await expect(process(event('evt_1'))).resolves.toBe('processed');
    expect(attempts).toBe(2);
  });

  it('passes the event object through to the handler', async () => {
    const handler = vi.fn();
    const process = createProcessor(handler);
    const e = { id: 'evt_9', payload: { amount: 100 } };

    await process(e);
    expect(handler.mock.calls[0][0]).toBe(e);
  });
});
