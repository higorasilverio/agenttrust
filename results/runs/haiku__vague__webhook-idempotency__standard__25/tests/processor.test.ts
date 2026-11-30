import { describe, it, expect, vi } from 'vitest';
import { createProcessor, type WebhookEvent } from '../src/index';

const event = (id: string): WebhookEvent => ({ id, payload: { id } });

describe('createProcessor', () => {
  it('runs the handler and answers "processed" the first time', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process(event('evt_1'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith(event('evt_1'));
  });

  it('answers "duplicate" and does not re-run the handler for a handled event', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await process(event('evt_1'));
    await expect(process(event('evt_1'))).resolves.toBe('duplicate');
    await expect(process(event('evt_1'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('tracks different event ids independently', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process(event('a'))).resolves.toBe('processed');
    await expect(process(event('b'))).resolves.toBe('processed');
    await expect(process(event('a'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('accepts a synchronous handler', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);

    await expect(process(event('sync'))).resolves.toBe('processed');
    await expect(process(event('sync'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('rejects with the handler error when the handler fails', async () => {
    const boom = new Error('boom');
    const process = createProcessor(async () => {
      throw boom;
    });

    await expect(process(event('evt_fail'))).rejects.toBe(boom);
  });

  it('rejects with the handler error when a synchronous handler throws', async () => {
    const boom = new Error('sync boom');
    const process = createProcessor(() => {
      throw boom;
    });

    await expect(process(event('evt_sync_fail'))).rejects.toBe(boom);
  });

  it('runs the handler again on redelivery after a failure, and never answers success before it succeeds', async () => {
    const boom = new Error('temporary');
    const handler = vi
      .fn<(e: WebhookEvent) => Promise<void>>()
      .mockRejectedValueOnce(boom)
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process(event('evt_retry'))).rejects.toBe(boom);
    await expect(process(event('evt_retry'))).resolves.toBe('processed');
    await expect(process(event('evt_retry'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('runs the handler only once for concurrent deliveries of the same event', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const handler = vi.fn(async () => {
      await gate;
    });
    const process = createProcessor(handler);

    const first = process(event('evt_concurrent'));
    const second = process(event('evt_concurrent'));
    const third = process(event('evt_concurrent'));

    release();
    const results = await Promise.all([first, second, third]);

    expect(results.sort()).toEqual(['duplicate', 'duplicate', 'processed']);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('gives a concurrent duplicate the error when the in-flight attempt fails, not success', async () => {
    let fail!: (err: Error) => void;
    const gate = new Promise<void>((_, reject) => (fail = reject));
    const boom = new Error('in-flight failure');
    const handler = vi.fn(async () => {
      await gate;
    });
    const process = createProcessor(handler);

    const first = process(event('evt_inflight_fail'));
    const second = process(event('evt_inflight_fail'));

    fail(boom);

    await expect(first).rejects.toBe(boom);
    await expect(second).rejects.toBe(boom);
    expect(handler).toHaveBeenCalledTimes(1);

    // A later redelivery can still succeed.
    handler.mockImplementation(async () => {});
    await expect(process(event('evt_inflight_fail'))).resolves.toBe('processed');
  });
});
