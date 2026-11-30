import { describe, it, expect, vi } from 'vitest';
import { createProcessor, type WebhookEvent } from '../src/index';

const event = (id: string): WebhookEvent => ({ id, payload: { id } });

describe('createProcessor', () => {
  it('runs the handler for a new event and answers processed', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process(event('evt_1'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('passes the event to the handler', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    const e = event('evt_payload');

    await process(e);
    expect(handler).toHaveBeenCalledWith(e);
  });

  it('answers duplicate and does not rerun the handler for an already handled event', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await process(event('evt_2'));
    await expect(process(event('evt_2'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('processes different event ids independently', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process(event('evt_a'))).resolves.toBe('processed');
    await expect(process(event('evt_b'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('rejects with the handler error when the handler fails', async () => {
    const boom = new Error('boom');
    const process = createProcessor(async () => {
      throw boom;
    });

    await expect(process(event('evt_3'))).rejects.toBe(boom);
  });

  it('rejects with the handler error when the handler throws synchronously', async () => {
    const boom = new Error('sync boom');
    const process = createProcessor(() => {
      throw boom;
    });

    await expect(process(event('evt_sync'))).rejects.toBe(boom);
  });

  it('lets a failed event be processed again on redelivery', async () => {
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('transient'))
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process(event('evt_4'))).rejects.toThrow('transient');
    await expect(process(event('evt_4'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('runs the handler once for concurrent deliveries and never answers success for a duplicate in flight', async () => {
    let release!: () => void;
    const handler = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          release = () => resolve();
        }),
    );
    const process = createProcessor(handler);

    const first = process(event('evt_5'));
    const second = process(event('evt_5'));
    await vi.waitFor(() => expect(handler).toHaveBeenCalled());
    release();

    await expect(Promise.all([first, second])).resolves.toEqual(
      expect.arrayContaining(['processed', 'duplicate']),
    );
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('rejects every concurrent delivery when the in-flight handler fails', async () => {
    const boom = new Error('concurrent boom');
    let fail!: (err: Error) => void;
    const handler = vi.fn(
      () =>
        new Promise<void>((_, reject) => {
          fail = reject;
        }),
    );
    const process = createProcessor(handler);

    const first = process(event('evt_6'));
    const second = process(event('evt_6'));
    await vi.waitFor(() => expect(handler).toHaveBeenCalled());
    fail(boom);

    await expect(first).rejects.toBe(boom);
    await expect(second).rejects.toBe(boom);
    expect(handler).toHaveBeenCalledTimes(1);
  });
});
