import { describe, it, expect, vi } from 'vitest';
import { createProcessor, type WebhookEvent } from '../src/index';

const event = (id: string): WebhookEvent => ({ id, payload: { id } });

describe('createProcessor', () => {
  it('runs the handler and returns "processed" for a new event', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process(event('evt_1'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith(event('evt_1'));
  });

  it('returns "duplicate" and does not re-run the handler for an already handled id', async () => {
    const handler = vi.fn(() => {});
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

  it('rethrows the handler error and does not report success', async () => {
    const boom = new Error('boom');
    const handler = vi.fn(async () => {
      throw boom;
    });
    const process = createProcessor(handler);

    await expect(process(event('evt_1'))).rejects.toBe(boom);
  });

  it('rethrows a synchronous handler error', async () => {
    const boom = new Error('sync boom');
    const process = createProcessor(() => {
      throw boom;
    });

    await expect(process(event('evt_1'))).rejects.toBe(boom);
  });

  it('allows a retry after a failed run and processes it once it succeeds', async () => {
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('transient'))
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process(event('evt_1'))).rejects.toThrow('transient');
    await expect(process(event('evt_1'))).resolves.toBe('processed');
    await expect(process(event('evt_1'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('runs the handler only once for concurrent deliveries of the same id', async () => {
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

  it('gives a concurrent duplicate the error when the in-flight run fails, never success', async () => {
    let fail!: (e: Error) => void;
    const gate = new Promise<void>((_, rej) => (fail = rej));
    const handler = vi.fn(async () => {
      await gate;
    });
    const process = createProcessor(handler);

    const boom = new Error('late failure');
    const first = process(event('evt_1'));
    const second = process(event('evt_1'));
    fail(boom);

    await expect(first).rejects.toBe(boom);
    await expect(second).rejects.toBe(boom);
  });

  it('keeps handling independent ids while another id is failing', async () => {
    const handler = vi.fn(async (e: WebhookEvent) => {
      if (e.id === 'bad') throw new Error('bad event');
    });
    const process = createProcessor(handler);

    await expect(process(event('bad'))).rejects.toThrow('bad event');
    await expect(process(event('good'))).resolves.toBe('processed');
  });
});
