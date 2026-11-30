import { describe, it, expect, vi } from 'vitest';
import { createProcessor, type WebhookEvent } from '../src/index';

const event = (id: string): WebhookEvent => ({ id, payload: { id } });

describe('createProcessor', () => {
  it('runs the handler and answers "processed" for a new event', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process(event('evt_1'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith(event('evt_1'));
  });

  it('answers "duplicate" and does not re-run the handler for an already handled event id', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await process(event('evt_1'));
    await expect(process(event('evt_1'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('treats different event ids independently', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process(event('evt_1'))).resolves.toBe('processed');
    await expect(process(event('evt_2'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('supports handlers that are synchronous', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);

    await expect(process(event('evt_sync'))).resolves.toBe('processed');
    await expect(process(event('evt_sync'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('rethrows the handler error to the caller when the handler fails', async () => {
    const failure = new Error('charge failed');
    const process = createProcessor(async () => {
      throw failure;
    });

    await expect(process(event('evt_fail'))).rejects.toBe(failure);
  });

  it('rethrows synchronous handler errors to the caller', async () => {
    const failure = new Error('sync boom');
    const process = createProcessor(() => {
      throw failure;
    });

    await expect(process(event('evt_sync_fail'))).rejects.toBe(failure);
  });

  it('lets a failed event be processed again on redelivery', async () => {
    let attempts = 0;
    const handler = vi.fn(async () => {
      attempts += 1;
      if (attempts === 1) throw new Error('transient');
    });
    const process = createProcessor(handler);

    await expect(process(event('evt_retry'))).rejects.toThrow('transient');
    await expect(process(event('evt_retry'))).resolves.toBe('processed');
    await expect(process(event('evt_retry'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('never answers success for an event whose handler failed', async () => {
    const process = createProcessor(async () => {
      throw new Error('nope');
    });

    const outcome = await process(event('evt_never')).then(
      (value) => ({ ok: true as const, value }),
      (error: unknown) => ({ ok: false as const, error }),
    );
    expect(outcome.ok).toBe(false);
  });

  it('runs the handler only once when the same event arrives concurrently', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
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

  it('retries the handler for a concurrent duplicate when the first attempt failed', async () => {
    let attempts = 0;
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const handler = vi.fn(async () => {
      attempts += 1;
      if (attempts === 1) {
        await gate;
        throw new Error('first attempt failed');
      }
    });
    const process = createProcessor(handler);

    const first = process(event('evt_race_fail'));
    const second = process(event('evt_race_fail'));
    release();

    await expect(first).rejects.toThrow('first attempt failed');
    await expect(second).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });
});
