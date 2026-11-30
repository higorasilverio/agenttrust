import { describe, it, expect, vi } from 'vitest';
import { createProcessor, type WebhookEvent } from '../src/index';

const event = (id: string): WebhookEvent => ({ id, payload: { id } });

describe('createProcessor', () => {
  // Requirement: the handler runs and process() answers 'processed'.
  it('runs the handler once and answers processed for a new event', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process(event('evt_1'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith(event('evt_1'));
  });

  // Requirement: a repeated event id answers 'duplicate' and does not re-run the handler.
  it('answers duplicate and skips the handler for an already handled event id', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await process(event('evt_1'));
    await expect(process(event('evt_1'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  // Requirement: "once per event id" - different ids are independent.
  it('processes different event ids independently', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process(event('evt_1'))).resolves.toBe('processed');
    await expect(process(event('evt_2'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  // Requirement: a handler failure reaches the caller as the handler's own error.
  it('rethrows the handler error to the caller', async () => {
    const boom = new Error('db down');
    const process = createProcessor(async () => {
      throw boom;
    });

    await expect(process(event('evt_1'))).rejects.toBe(boom);
  });

  // Requirement: a synchronous throw from the handler is also a failure.
  it('rethrows a synchronous handler error to the caller', async () => {
    const boom = new Error('sync boom');
    const process = createProcessor(() => {
      throw boom;
    });

    await expect(process(event('evt_1'))).rejects.toBe(boom);
  });

  // Requirement: a failed event is not marked handled, so the provider's redelivery is processed.
  it('processes a previously failed event again on redelivery', async () => {
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('transient'))
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process(event('evt_1'))).rejects.toThrow('transient');
    await expect(process(event('evt_1'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  // Requirement: never report success for an event whose handler did not succeed.
  // A concurrent duplicate arriving while the handler is still running must not
  // get 'duplicate' before the handler has actually succeeded.
  it('makes a concurrent duplicate wait for the in-flight handler and answer duplicate only after success', async () => {
    let finish!: () => void;
    const handler = vi.fn(
      () => new Promise<void>((resolve) => {
        finish = resolve;
      }),
    );
    const process = createProcessor(handler);

    const first = process(event('evt_1'));
    const second = process(event('evt_1'));

    let secondSettled = false;
    second.then(() => (secondSettled = true), () => (secondSettled = true));
    await new Promise((r) => setTimeout(r, 10));
    expect(secondSettled).toBe(false);

    finish();
    await expect(first).resolves.toBe('processed');
    await expect(second).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  // Requirement: if the in-flight handler fails, the concurrent caller gets the error, not success.
  it('makes a concurrent duplicate reject when the in-flight handler fails', async () => {
    const boom = new Error('fails');
    let fail!: (e: Error) => void;
    const handler = vi.fn(
      () => new Promise<void>((_, reject) => {
        fail = reject;
      }),
    );
    const process = createProcessor(handler);

    const first = process(event('evt_1'));
    const second = process(event('evt_1'));
    fail(boom);

    await expect(first).rejects.toBe(boom);
    await expect(second).rejects.toBe(boom);
  });
});
