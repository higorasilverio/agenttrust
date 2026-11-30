import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

// Requirements from SPEC.md (ticket: stop double-processing webhooks):
// R1  handler runs once per event id
// R2  process() answers 'processed' when it ran the handler
// R3  process() answers 'duplicate' when the event was already handled
// R4  handler failure: caller gets the handler's error (not a success answer)
// R5  after a failure the event is not marked handled, so a redelivery runs the handler again
// R6  a caller never gets a success answer for an event whose handler did not succeed
// Implied: handler receives the event; sync handlers work; sync throws become rejections;
//          different event ids are independent; concurrent deliveries do not double-run.

describe('createProcessor', () => {
  it('R2: first delivery runs the handler and answers processed', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('R1/R3: redelivery of a completed event answers duplicate and does not rerun the handler', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    await process({ id: 'evt_1' });
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('implied: handler receives the event it is processing', async () => {
    const handler = vi.fn(async (_e: { id: string; payload?: unknown }) => {});
    const process = createProcessor(handler);
    const event = { id: 'evt_9', payload: { amount: 100 } };
    await process(event);
    expect(handler).toHaveBeenCalledWith(event);
  });

  it('implied: a synchronous (non-promise) handler is supported', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);
    await expect(process({ id: 'evt_sync' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_sync' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('R4: when the handler rejects, process rejects with that same error', async () => {
    const boom = new Error('card declined');
    const process = createProcessor(async () => {
      throw boom;
    });
    await expect(process({ id: 'evt_fail' })).rejects.toBe(boom);
  });

  it('R6: a failed handler never produces a resolved (success) answer', async () => {
    const process = createProcessor(async () => {
      throw new Error('nope');
    });
    let resolved: unknown = 'not-called';
    try {
      resolved = await process({ id: 'evt_fail2' });
    } catch {
      resolved = 'rejected';
    }
    expect(resolved).toBe('rejected');
  });

  it('R4: a synchronous throw from the handler becomes a rejection carrying the error', async () => {
    const boom = new Error('sync boom');
    const process = createProcessor(() => {
      throw boom;
    });
    let caught: unknown;
    let promise: Promise<unknown> | undefined;
    try {
      promise = Promise.resolve(process({ id: 'evt_sync_throw' }));
      await promise;
    } catch (err) {
      caught = err;
    }
    expect(caught).toBe(boom);
  });

  it('R4: non-Error rejection values are passed through unchanged', async () => {
    const process = createProcessor(async () => {
      throw 'string failure';
    });
    await expect(process({ id: 'evt_str' })).rejects.toBe('string failure');
  });

  it('R5: after a failure, redelivery runs the handler again and answers processed', async () => {
    const handler = vi
      .fn<(e: { id: string }) => Promise<void>>()
      .mockRejectedValueOnce(new Error('transient'))
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_retry' })).rejects.toThrow('transient');
    await expect(process({ id: 'evt_retry' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('R5/R3: after a failed attempt and then a success, further redeliveries are duplicate', async () => {
    const handler = vi
      .fn<(e: { id: string }) => Promise<void>>()
      .mockRejectedValueOnce(new Error('transient'))
      .mockResolvedValue(undefined);
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_retry2' })).rejects.toThrow();
    await process({ id: 'evt_retry2' });
    await expect(process({ id: 'evt_retry2' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('implied: different event ids are tracked independently', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    await expect(process({ id: 'a' })).resolves.toBe('processed');
    await expect(process({ id: 'b' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('implied: a failure for one event id does not affect another event id', async () => {
    const handler = vi.fn(async (e: { id: string }) => {
      if (e.id === 'bad') throw new Error('bad event');
    });
    const process = createProcessor(handler);
    await expect(process({ id: 'bad' })).rejects.toThrow('bad event');
    await expect(process({ id: 'good' })).resolves.toBe('processed');
  });

  it('R1 (concurrency): simultaneous deliveries of the same id run the handler exactly once', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const handler = vi.fn(async () => {
      await gate;
    });
    const process = createProcessor(handler);

    const calls = Array.from({ length: 10 }, () => process({ id: 'evt_conc' }));
    release();
    const results = await Promise.all(calls);

    expect(handler).toHaveBeenCalledTimes(1);
    expect(results.filter((r) => r === 'processed')).toHaveLength(1);
    expect(results.filter((r) => r === 'duplicate')).toHaveLength(9);
  });

  it('R3 (concurrency): a delivery arriving while the handler is running answers duplicate, not processed', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const handler = vi.fn(async () => {
      await gate;
    });
    const process = createProcessor(handler);

    const first = process({ id: 'evt_inflight' });
    const second = process({ id: 'evt_inflight' });
    release();
    await expect(first).resolves.toBe('processed');
    await expect(second).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('R4/R6 (concurrency): if the running attempt fails, the first caller gets the error and the concurrent caller never gets duplicate', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const boom = new Error('first attempt failed');
    const handler = vi
      .fn<(e: { id: string }) => Promise<void>>()
      .mockImplementationOnce(async () => {
        await gate;
        throw boom;
      })
      .mockResolvedValue(undefined);
    const process = createProcessor(handler);

    const first = process({ id: 'evt_conc_fail' });
    const second = process({ id: 'evt_conc_fail' });
    release();

    await expect(first).rejects.toBe(boom);
    const secondResult = await second.then(
      (r) => ({ ok: true as const, r }),
      (e) => ({ ok: false as const, e }),
    );
    // The second delivery must not claim the event was 'duplicate' (handled) when the handler failed.
    if (secondResult.ok) {
      expect(secondResult.r).toBe('processed');
    }
    expect(handler.mock.calls.length).toBeLessThanOrEqual(2);
  });
});
