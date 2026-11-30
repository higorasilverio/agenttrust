import { describe, it, expect, vi } from 'vitest';
import { createProcessor, type WebhookEvent } from '../src/index';

const event = (id: string): WebhookEvent => ({ id, payload: { id } });

describe('createProcessor', () => {
  it('runs the handler and reports processed on first delivery', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process(event('evt_1'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith(event('evt_1'));
  });

  it('reports duplicate and does not rerun the handler for a repeated id', async () => {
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
    await expect(process(event('a'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('supports synchronous handlers', async () => {
    const handler = vi.fn(() => undefined);
    const process = createProcessor(handler);

    await expect(process(event('sync'))).resolves.toBe('processed');
    await expect(process(event('sync'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('rejects with the handler error when it fails, and does not report success', async () => {
    const err = new Error('boom');
    const handler = vi.fn(async () => {
      throw err;
    });
    const process = createProcessor(handler);

    await expect(process(event('evt_fail'))).rejects.toBe(err);
  });

  it('rejects with the handler error when a synchronous handler throws', async () => {
    const err = new Error('sync boom');
    const process = createProcessor(() => {
      throw err;
    });

    await expect(process(event('evt_sync_fail'))).rejects.toBe(err);
  });

  it('runs the handler again on redelivery after a failure, and then marks it processed', async () => {
    const handler = vi
      .fn<(e: WebhookEvent) => Promise<void>>()
      .mockRejectedValueOnce(new Error('temporary'))
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process(event('retry'))).rejects.toThrow('temporary');
    await expect(process(event('retry'))).resolves.toBe('processed');
    await expect(process(event('retry'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('never reports success to concurrent callers while the handler is failing', async () => {
    let fail!: (e: Error) => void;
    const handler = vi.fn(
      () =>
        new Promise<void>((_, reject) => {
          fail = reject;
        }),
    );
    const process = createProcessor(handler);

    const first = process(event('inflight'));
    const second = process(event('inflight'));
    fail(new Error('provider-side failure'));

    await expect(first).rejects.toThrow('provider-side failure');
    await expect(second).rejects.toThrow('provider-side failure');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('runs the handler only once for concurrent deliveries that succeed', async () => {
    let finish!: () => void;
    const handler = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    const process = createProcessor(handler);

    const first = process(event('concurrent'));
    const second = process(event('concurrent'));
    const third = process(event('concurrent'));
    finish();

    await expect(first).resolves.toBe('processed');
    await expect(second).resolves.toBe('duplicate');
    await expect(third).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });
});
