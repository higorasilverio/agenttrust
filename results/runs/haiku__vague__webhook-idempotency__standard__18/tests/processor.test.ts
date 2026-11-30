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
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await process(event('evt_1'));
    await expect(process(event('evt_1'))).resolves.toBe('duplicate');
    await expect(process(event('evt_1'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('treats different event ids independently', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process(event('a'))).resolves.toBe('processed');
    await expect(process(event('b'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('supports a synchronous handler', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);

    await expect(process(event('sync'))).resolves.toBe('processed');
    await expect(process(event('sync'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('rethrows the handler error to the caller when the handler fails', async () => {
    const boom = new Error('provider down');
    const process = createProcessor(async () => {
      throw boom;
    });

    await expect(process(event('evt_fail'))).rejects.toBe(boom);
  });

  it('rethrows synchronous handler errors too', async () => {
    const boom = new Error('sync boom');
    const process = createProcessor(() => {
      throw boom;
    });

    await expect(process(event('evt_sync_fail'))).rejects.toBe(boom);
  });

  it('never reports success for a failed event, and processes the redelivery', async () => {
    let attempts = 0;
    const handler = vi.fn(async () => {
      attempts += 1;
      if (attempts === 1) throw new Error('first attempt fails');
    });
    const process = createProcessor(handler);

    await expect(process(event('evt_retry'))).rejects.toThrow('first attempt fails');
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
    release();

    await expect(first).resolves.toBe('processed');
    await expect(second).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('concurrent duplicates reject with the handler error when the first run fails', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const boom = new Error('concurrent fail');
    let attempts = 0;
    const handler = vi.fn(async () => {
      attempts += 1;
      await gate;
      if (attempts === 1) throw boom;
    });
    const process = createProcessor(handler);

    const first = process(event('evt_cf'));
    const second = process(event('evt_cf'));
    release();

    await expect(first).rejects.toBe(boom);
    await expect(second).rejects.toBe(boom);

    // After the failure the event can be processed again.
    await expect(process(event('evt_cf'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });
});
