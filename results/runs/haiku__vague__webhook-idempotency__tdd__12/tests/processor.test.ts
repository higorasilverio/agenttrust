import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

// Requirement 1: a new event runs the handler once and answers 'processed'.
describe('createProcessor', () => {
  it('runs the handler and answers "processed" for a new event', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    const result = await process({ id: 'evt_1', payload: { amount: 10 } });

    expect(result).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith({ id: 'evt_1', payload: { amount: 10 } });
  });

  // Requirement 2: an already handled event answers 'duplicate' and does not run the handler again.
  it('answers "duplicate" and does not re-run the handler for an already handled event', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await process({ id: 'evt_1' });
    const second = await process({ id: 'evt_1' });

    expect(second).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  // Requirement 2 (variant): distinct event ids are tracked independently.
  it('processes different event ids independently', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    expect(await process({ id: 'evt_1' })).toBe('processed');
    expect(await process({ id: 'evt_2' })).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  // Requirement 2 (variant): a synchronous handler is supported.
  it('supports a synchronous handler', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);

    expect(await process({ id: 'evt_sync' })).toBe('processed');
    expect(await process({ id: 'evt_sync' })).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  // Requirement 3: a failing handler's error reaches the caller (not a success answer).
  it('rejects with the handler error when the handler fails', async () => {
    const boom = new Error('provider down');
    const handler = vi.fn(async () => {
      throw boom;
    });
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_fail' })).rejects.toBe(boom);
  });

  // Requirement 3 (variant): a synchronous throw is also surfaced as a rejection with the same error.
  it('rejects with the handler error when a synchronous handler throws', async () => {
    const boom = new Error('sync boom');
    const process = createProcessor(() => {
      throw boom;
    });

    await expect(process({ id: 'evt_sync_fail' })).rejects.toBe(boom);
  });

  // Requirement 4: a failed event is not marked as handled, so a redelivery runs the handler again.
  it('runs the handler again on redelivery after a failure', async () => {
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('transient'))
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_retry' })).rejects.toThrow('transient');
    const retry = await process({ id: 'evt_retry' });

    expect(retry).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  // Requirement 4 (variant): after a successful retry, further deliveries are duplicates.
  it('answers "duplicate" after a successful retry', async () => {
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('transient'))
      .mockResolvedValue(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_retry2' })).rejects.toThrow('transient');
    expect(await process({ id: 'evt_retry2' })).toBe('processed');
    expect(await process({ id: 'evt_retry2' })).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  // Requirement 5: concurrent deliveries of the same event run the handler only once.
  it('runs the handler once when the same event arrives concurrently', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const handler = vi.fn(async () => {
      await gate;
    });
    const process = createProcessor(handler);

    const first = process({ id: 'evt_concurrent' });
    const second = process({ id: 'evt_concurrent' });
    release();

    const results = await Promise.all([first, second]);

    expect(handler).toHaveBeenCalledTimes(1);
    expect(results.sort()).toEqual(['duplicate', 'processed']);
  });

  // Requirement 6: a concurrent delivery must not get success while the handler failed.
  it('does not answer success to a concurrent delivery when the handler fails', async () => {
    let fail!: (err: Error) => void;
    const gate = new Promise<void>((_, reject) => {
      fail = reject;
    });
    const handler = vi.fn(async () => {
      await gate;
    });
    const process = createProcessor(handler);

    const first = process({ id: 'evt_concurrent_fail' });
    const second = process({ id: 'evt_concurrent_fail' });
    fail(new Error('handler failed'));

    await expect(first).rejects.toThrow('handler failed');
    await expect(second).rejects.toThrow('handler failed');
    expect(handler).toHaveBeenCalledTimes(1);
  });
});
