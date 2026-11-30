import { describe, it, expect, vi } from 'vitest';
import { createProcessor, type WebhookEvent } from '../src/index';

const event = (id: string): WebhookEvent => ({ id, payload: { id } });

describe('createProcessor', () => {
  it('runs the handler and answers processed for a new event', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process(event('evt_1'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith(event('evt_1'));
  });

  it('answers duplicate and skips the handler for an already handled event', async () => {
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

  it('supports synchronous handlers', async () => {
    const handler = vi.fn(() => undefined);
    const process = createProcessor(handler);

    await expect(process(event('sync'))).resolves.toBe('processed');
  });

  it('re-throws the handler error and does not record the event', async () => {
    const error = new Error('boom');
    const handler = vi.fn()
      .mockRejectedValueOnce(error)
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process(event('evt_f'))).rejects.toBe(error);
    // Provider redelivers: the handler must run again and this time succeed.
    await expect(process(event('evt_f'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('re-throws synchronous handler errors and does not record the event', async () => {
    const error = new Error('sync boom');
    const handler = vi.fn()
      .mockImplementationOnce(() => {
        throw error;
      })
      .mockImplementationOnce(() => undefined);
    const process = createProcessor(handler);

    await expect(process(event('evt_s'))).rejects.toBe(error);
    await expect(process(event('evt_s'))).resolves.toBe('processed');
  });

  it('never answers success for an event whose handler failed, even with repeated failures', async () => {
    const handler = vi.fn(async () => {
      throw new Error('down');
    });
    const process = createProcessor(handler);

    await expect(process(event('evt_x'))).rejects.toThrow('down');
    await expect(process(event('evt_x'))).rejects.toThrow('down');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('runs the handler only once for concurrent deliveries of the same event', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const handler = vi.fn(async () => {
      await gate;
    });
    const process = createProcessor(handler);

    const first = process(event('dup'));
    const second = process(event('dup'));
    release();

    await expect(Promise.all([first, second])).resolves.toEqual(['processed', 'duplicate']);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('gives a concurrent duplicate the error when the in-flight attempt fails', async () => {
    const error = new Error('fail in flight');
    let reject!: (e: unknown) => void;
    const gate = new Promise<void>((_resolve, rej) => {
      reject = rej;
    });
    const handler = vi.fn()
      .mockImplementationOnce(async () => {
        await gate;
      })
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    const first = process(event('race'));
    const second = process(event('race'));
    reject(error);

    await expect(first).rejects.toBe(error);
    await expect(second).rejects.toBe(error);
    // A later redelivery is still allowed to process the event.
    await expect(process(event('race'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });
});
