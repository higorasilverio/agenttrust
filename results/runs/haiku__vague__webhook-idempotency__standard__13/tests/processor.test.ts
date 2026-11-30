import { describe, it, expect, vi } from 'vitest';
import { createProcessor, type WebhookEvent } from '../src/index';

const event = (id: string): WebhookEvent => ({ id, payload: { id } });

describe('createProcessor', () => {
  it('runs the handler and answers processed the first time', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process(event('evt_1'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith(event('evt_1'));
  });

  it('answers duplicate and does not rerun the handler for an already handled event', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);

    await process(event('evt_1'));
    await expect(process(event('evt_1'))).resolves.toBe('duplicate');
    await expect(process(event('evt_1'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('tracks different event ids independently', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);

    await expect(process(event('a'))).resolves.toBe('processed');
    await expect(process(event('b'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('rethrows the handler error to the caller', async () => {
    const boom = new Error('provider charge failed');
    const process = createProcessor(async () => {
      throw boom;
    });

    await expect(process(event('evt_1'))).rejects.toBe(boom);
  });

  it('rethrows synchronous handler errors without answering success', async () => {
    const boom = new Error('sync failure');
    const process = createProcessor(() => {
      throw boom;
    });

    await expect(process(event('evt_1'))).rejects.toBe(boom);
  });

  it('lets a failed event be processed again on redelivery', async () => {
    const handler = vi
      .fn<(e: WebhookEvent) => void>()
      .mockImplementationOnce(() => {
        throw new Error('transient');
      })
      .mockImplementationOnce(() => {});
    const process = createProcessor(handler);

    await expect(process(event('evt_1'))).rejects.toThrow('transient');
    await expect(process(event('evt_1'))).resolves.toBe('processed');
    await expect(process(event('evt_1'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('never answers success for an event whose handler failed, even when called concurrently', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const boom = new Error('late failure');
    const handler = vi.fn(async () => {
      await gate;
      throw boom;
    });
    const process = createProcessor(handler);

    const first = process(event('evt_1'));
    const second = process(event('evt_1'));
    release();

    await expect(first).rejects.toBe(boom);
    await expect(second).rejects.toBe(boom);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('runs the handler once when concurrent calls arrive for a successful event', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const handler = vi.fn(async () => {
      await gate;
    });
    const process = createProcessor(handler);

    const first = process(event('evt_1'));
    const second = process(event('evt_1'));
    release();

    await expect(first).resolves.toBe('processed');
    await expect(second).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('keeps separate processors independent of each other', async () => {
    const handlerA = vi.fn(() => {});
    const handlerB = vi.fn(() => {});
    const processA = createProcessor(handlerA);
    const processB = createProcessor(handlerB);

    await processA(event('evt_1'));
    await expect(processB(event('evt_1'))).resolves.toBe('processed');
    expect(handlerB).toHaveBeenCalledTimes(1);
  });
});
