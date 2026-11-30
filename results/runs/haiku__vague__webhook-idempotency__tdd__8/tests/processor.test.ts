import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

describe('createProcessor', () => {
  // Req 1: the handler runs once per event id; first call answers 'processed'.
  it('runs the handler and answers "processed" for a new event', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    const result = await process({ id: 'evt_1', payload: { amount: 10 } });

    expect(result).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith({ id: 'evt_1', payload: { amount: 10 } });
  });

  // Req 1: a repeated event id answers 'duplicate' and does not re-run the handler.
  it('answers "duplicate" and skips the handler for an already handled event id', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await process({ id: 'evt_1' });
    const second = await process({ id: 'evt_1' });

    expect(second).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  // Req 1: idempotency is keyed by event id, so distinct ids are independent.
  it('processes distinct event ids independently', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    expect(await process({ id: 'evt_1' })).toBe('processed');
    expect(await process({ id: 'evt_2' })).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  // Req 1: the handler may be synchronous; it still counts as run once.
  it('supports a synchronous handler', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);

    expect(await process({ id: 'evt_sync' })).toBe('processed');
    expect(await process({ id: 'evt_sync' })).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  // Req 2: a handler failure is surfaced to the caller as the same error.
  it('rejects with the handler error when the handler fails', async () => {
    const boom = new Error('card declined');
    const process = createProcessor(async () => {
      throw boom;
    });

    await expect(process({ id: 'evt_fail' })).rejects.toBe(boom);
  });

  // Req 2: a synchronous throw from the handler also reaches the caller as an error.
  it('rejects with the handler error when a synchronous handler throws', async () => {
    const boom = new Error('sync failure');
    const process = createProcessor(() => {
      throw boom;
    });

    await expect(process({ id: 'evt_sync_fail' })).rejects.toBe(boom);
  });

  // Req 2: a failed event is not recorded as handled, so redelivery is processed.
  it('processes a redelivered event after its earlier handler failed', async () => {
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

  // Req 3: concurrent deliveries of the same event run the handler only once.
  it('runs the handler once when the same event arrives concurrently', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const handler = vi.fn(async () => {
      await gate;
    });
    const process = createProcessor(handler);

    const first = process({ id: 'evt_race' });
    const second = process({ id: 'evt_race' });
    release();

    const results = await Promise.all([first, second]);

    expect(handler).toHaveBeenCalledTimes(1);
    expect(results.sort()).toEqual(['duplicate', 'processed']);
  });

  // Req 3: a concurrent duplicate must not report success while the handler failed.
  it('never answers success to a concurrent duplicate when the handler fails', async () => {
    let fail!: (err: Error) => void;
    const gate = new Promise<void>((_resolve, reject) => {
      fail = reject;
    });
    const boom = new Error('provider timeout');
    const handler = vi.fn(async () => {
      await gate;
    });
    const process = createProcessor(handler);

    const first = process({ id: 'evt_race_fail' });
    const second = process({ id: 'evt_race_fail' });
    fail(boom);

    await expect(first).rejects.toBe(boom);
    await expect(second).rejects.toBe(boom);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  // Req 2 + 3: after a failed attempt, a later delivery is allowed to try again.
  it('retries the handler on a later delivery after a concurrent failure', async () => {
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('down'))
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_again' })).rejects.toThrow('down');
    expect(await process({ id: 'evt_again' })).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });
});
