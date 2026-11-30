import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

describe('createProcessor', () => {
  // Requirement: the handler runs and process() answers 'processed' for a new event.
  it('runs the handler and answers processed for a new event', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    const result = await process({ id: 'evt_1' });

    expect(result).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith({ id: 'evt_1' });
  });

  // Requirement: the handler runs once per event id; a repeat answers 'duplicate'.
  it('answers duplicate and does not rerun the handler for an already handled event', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await process({ id: 'evt_1' });
    const second = await process({ id: 'evt_1' });

    expect(second).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  // Requirement: dedupe is per event id, not global.
  it('processes different event ids independently', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    expect(await process({ id: 'evt_1' })).toBe('processed');
    expect(await process({ id: 'evt_2' })).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  // Requirement: handler errors reach the caller.
  it('rejects with the handler error when the handler fails', async () => {
    const boom = new Error('provider down');
    const process = createProcessor(async () => {
      throw boom;
    });

    await expect(process({ id: 'evt_1' })).rejects.toBe(boom);
  });

  // Requirement: a synchronous throw from the handler is also surfaced as a rejection.
  it('rejects when a synchronous handler throws', async () => {
    const boom = new Error('sync failure');
    const process = createProcessor(() => {
      throw boom;
    });

    await expect(process({ id: 'evt_1' })).rejects.toBe(boom);
  });

  // Requirement: a failed event is not marked handled, so the provider's redelivery runs it again.
  it('reruns the handler on redelivery after a failure and answers processed', async () => {
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('transient'))
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).rejects.toThrow('transient');
    const retry = await process({ id: 'evt_1' });

    expect(retry).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  // Requirement: never answer success for an event whose handler did not succeed.
  it('never answers success for an event whose handler failed', async () => {
    const process = createProcessor(async () => {
      throw new Error('nope');
    });

    await expect(process({ id: 'evt_1' })).rejects.toThrow('nope');
    await expect(process({ id: 'evt_1' })).rejects.toThrow('nope');
  });

  // Requirement: concurrent deliveries of the same event run the handler only once.
  it('runs the handler once when the same event arrives concurrently', async () => {
    const handler = vi.fn(
      () => new Promise<void>((resolve) => setTimeout(resolve, 10)),
    );
    const process = createProcessor(handler);

    const results = await Promise.all([
      process({ id: 'evt_1' }),
      process({ id: 'evt_1' }),
    ]);

    expect(handler).toHaveBeenCalledTimes(1);
    expect(results.sort()).toEqual(['duplicate', 'processed']);
  });

  // Requirement: a concurrent duplicate must not see success if the in-flight handler fails.
  it('rejects a concurrent duplicate when the in-flight handler fails', async () => {
    const process = createProcessor(
      () =>
        new Promise<void>((_, reject) =>
          setTimeout(() => reject(new Error('fail later')), 10),
        ),
    );

    const outcomes = await Promise.allSettled([
      process({ id: 'evt_1' }),
      process({ id: 'evt_1' }),
    ]);

    expect(outcomes.every((o) => o.status === 'rejected')).toBe(true);
  });
});
