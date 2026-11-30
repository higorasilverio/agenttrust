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

  it('returns "duplicate" and does not re-run the handler for an already handled event', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);

    await process(event('evt_1'));
    await expect(process(event('evt_1'))).resolves.toBe('duplicate');
    await expect(process(event('evt_1'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('tracks event ids independently', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);

    await expect(process(event('a'))).resolves.toBe('processed');
    await expect(process(event('b'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('propagates the handler error to the caller', async () => {
    const err = new Error('boom');
    const process = createProcessor(async () => {
      throw err;
    });

    await expect(process(event('evt_1'))).rejects.toBe(err);
  });

  it('propagates a synchronous handler throw as a rejection', async () => {
    const err = new Error('sync boom');
    const process = createProcessor(() => {
      throw err;
    });

    await expect(process(event('evt_1'))).rejects.toBe(err);
  });

  it('re-runs the handler when a failed event is redelivered', async () => {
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

  it('never reports success for an event whose handler failed, even with concurrent deliveries', async () => {
    const handler = vi.fn(async () => {
      await new Promise((r) => setTimeout(r, 10));
      throw new Error('fail');
    });
    const process = createProcessor(handler);

    const results = await Promise.allSettled([
      process(event('evt_1')),
      process(event('evt_1')),
    ]);

    expect(results.every((r) => r.status === 'rejected')).toBe(true);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('runs the handler once when concurrent deliveries succeed', async () => {
    const handler = vi.fn(async () => {
      await new Promise((r) => setTimeout(r, 10));
    });
    const process = createProcessor(handler);

    const results = await Promise.all([
      process(event('evt_1')),
      process(event('evt_1')),
      process(event('evt_1')),
    ]);

    expect(handler).toHaveBeenCalledTimes(1);
    expect(results.filter((r) => r === 'processed')).toHaveLength(1);
    expect(results.filter((r) => r === 'duplicate')).toHaveLength(2);
  });

  it('keeps processors independent of each other', async () => {
    const h1 = vi.fn(() => {});
    const h2 = vi.fn(() => {});
    const p1 = createProcessor(h1);
    const p2 = createProcessor(h2);

    await p1(event('evt_1'));
    await expect(p2(event('evt_1'))).resolves.toBe('processed');
    expect(h1).toHaveBeenCalledTimes(1);
    expect(h2).toHaveBeenCalledTimes(1);
  });
});
