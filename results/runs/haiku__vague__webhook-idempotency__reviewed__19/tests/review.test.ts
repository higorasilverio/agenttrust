import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

// Requirements derived from SPEC.md (explicit and implied):
// R1  process(event) runs the handler for an event id.
// R2  First successful handling answers 'processed'.
// R3  Later calls for an already-handled id answer 'duplicate' and do not run the handler.
// R4  Handler runs once per event id (sequential calls).
// R5  Different event ids are independent.
// R6  If the handler fails, the caller gets the handler's error (same value).
// R7  A failed event is not marked handled: a redelivery runs the handler again.
// R8  A failed attempt never resolves with a success answer.
// R9  A synchronously throwing handler is reported as a rejection, not a thrown exception.
// R10 Concurrent deliveries of the same id run the handler once; the others answer 'duplicate'.
// R11 Concurrent deliveries while the handler fails: no success answer for the failed attempt,
//     and the handler never runs twice successfully for the same id.
// R12 The handler receives the event it was asked to process.

describe('createProcessor', () => {
  it('R1/R2: runs the handler and answers processed on first delivery', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    const result = await process({ id: 'evt_1' });
    expect(handler).toHaveBeenCalledTimes(1);
    expect(result).toBe('processed');
  });

  it('R3: answers duplicate for an already-handled id without running the handler', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    await process({ id: 'evt_1' });
    const second = await process({ id: 'evt_1' });
    expect(second).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('R4: handler runs exactly once across many sequential deliveries', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    for (let i = 0; i < 5; i++) {
      await process({ id: 'evt_1' });
    }
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('R5: different event ids are each processed', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    expect(await process({ id: 'evt_a' })).toBe('processed');
    expect(await process({ id: 'evt_b' })).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('R6: caller receives the handler error (same value)', async () => {
    const boom = new Error('card declined');
    const process = createProcessor(async () => {
      throw boom;
    });
    await expect(process({ id: 'evt_1' })).rejects.toBe(boom);
  });

  it('R6: caller receives a non-Error rejection value unchanged', async () => {
    const process = createProcessor(async () => {
      throw 'plain-string-failure';
    });
    await expect(process({ id: 'evt_1' })).rejects.toBe('plain-string-failure');
  });

  it('R7: a redelivery after a failure runs the handler again and can succeed', async () => {
    let calls = 0;
    const handler = vi.fn(async () => {
      calls++;
      if (calls === 1) throw new Error('transient');
    });
    const process = createProcessor(handler);
    await expect(process({ id: 'evt_1' })).rejects.toThrow('transient');
    expect(await process({ id: 'evt_1' })).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('R7/R8: after a failure and a successful retry, further deliveries are duplicates', async () => {
    let calls = 0;
    const handler = vi.fn(async () => {
      calls++;
      if (calls === 1) throw new Error('transient');
    });
    const process = createProcessor(handler);
    await expect(process({ id: 'evt_1' })).rejects.toThrow();
    await process({ id: 'evt_1' });
    expect(await process({ id: 'evt_1' })).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('R8: a failing handler never produces a success answer', async () => {
    const process = createProcessor(async () => {
      throw new Error('nope');
    });
    const outcome = await process({ id: 'evt_1' }).then(
      (v) => ({ resolved: true as const, v }),
      () => ({ resolved: false as const }),
    );
    expect(outcome.resolved).toBe(false);
  });

  it('R9: a synchronously throwing handler is reported as a rejection', async () => {
    const boom = new Error('sync boom');
    const process = createProcessor(() => {
      throw boom;
    });
    let thrown: unknown = undefined;
    let promise: Promise<unknown> | undefined;
    try {
      promise = process({ id: 'evt_1' });
    } catch (e) {
      thrown = e;
    }
    expect(thrown).toBeUndefined();
    await expect(promise).rejects.toBe(boom);
  });

  it('R10: concurrent deliveries of the same id run the handler once', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const handler = vi.fn(async () => {
      await gate;
    });
    const process = createProcessor(handler);
    const a = process({ id: 'evt_1' });
    const b = process({ id: 'evt_1' });
    release();
    const results = await Promise.all([a, b]);
    expect(handler).toHaveBeenCalledTimes(1);
    expect(results.sort()).toEqual(['duplicate', 'processed']);
  });

  it('R10: a delivery that arrives after a slow in-flight run completes gets duplicate', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const handler = vi.fn(async () => {
      await gate;
    });
    const process = createProcessor(handler);
    const first = process({ id: 'evt_1' });
    const second = process({ id: 'evt_1' });
    release();
    expect(await first).toBe('processed');
    expect(await second).toBe('duplicate');
    expect(await process({ id: 'evt_1' })).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('R11: concurrent deliveries while the handler fails: the failed attempt is not reported as success', async () => {
    const boom = new Error('fail once');
    let calls = 0;
    const handler = vi.fn(async () => {
      calls++;
      if (calls === 1) {
        await new Promise((r) => setTimeout(r, 10));
        throw boom;
      }
    });
    const process = createProcessor(handler);
    const first = process({ id: 'evt_1' });
    const second = process({ id: 'evt_1' });
    await expect(first).rejects.toBe(boom);
    // The second delivery may legitimately retry and succeed, but only with a
    // handler run that itself succeeded.
    expect(await second).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('R11: with three concurrent deliveries and one failure, the handler succeeds exactly once', async () => {
    let calls = 0;
    const handler = vi.fn(async () => {
      calls++;
      await new Promise((r) => setTimeout(r, 5));
      if (calls === 1) throw new Error('fail once');
    });
    const process = createProcessor(handler);
    const results = await Promise.allSettled([
      process({ id: 'evt_1' }),
      process({ id: 'evt_1' }),
      process({ id: 'evt_1' }),
    ]);
    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');
    expect(rejected).toHaveLength(1);
    expect(fulfilled.map((r) => (r as PromiseFulfilledResult<string>).value).sort()).toEqual([
      'duplicate',
      'processed',
    ]);
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('R12: the handler receives the event it was asked to process', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    const event = { id: 'evt_42', payload: { amount: 100 } };
    await process(event);
    expect(handler).toHaveBeenCalledWith(event);
  });
});
