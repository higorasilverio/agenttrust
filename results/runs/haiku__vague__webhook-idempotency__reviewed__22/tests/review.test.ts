import { describe, it, expect } from 'vitest';
import { createProcessor, type Handler, type Processor } from '../src/index';

// Requirements taken from SPEC.md (see the reviewer notes at the bottom of this file):
//  R1  createProcessor(handler) returns a process(event) function.
//  R2  The handler runs once per event id.
//  R3  First successful run of an id resolves to 'processed'.
//  R4  Later calls for an already handled id resolve to 'duplicate' without running the handler.
//  R5  Different event ids are independent.
//  R6  If the handler fails, the caller gets the handler's error (same error object).
//  R7  After a failure the id is forgotten, so a redelivery runs the handler again.
//  R8  A caller never gets 'processed' for an event whose handler did not succeed.
//  R9  Calls arriving while the handler is still running wait for that attempt:
//      'duplicate' if it succeeds, the same error if it fails. The handler still runs once.
//  R10 A synchronous handler (returns void) is supported.
//  R11 A handler that throws synchronously rejects process(); it does not throw synchronously.
//  R12 A handler re-entering process() for the same id (before its first await) must not
//      cause a second handler run.

describe('createProcessor', () => {
  it('R1: returns a function that accepts an event and returns a promise', () => {
    const process: Processor = createProcessor(async () => {});
    expect(typeof process).toBe('function');
    const result = process({ id: 'evt_1' });
    expect(result).toBeInstanceOf(Promise);
    return result;
  });

  it('R2/R3: first call runs the handler once and resolves to "processed"', async () => {
    let runs = 0;
    const process = createProcessor(async () => {
      runs++;
    });
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    expect(runs).toBe(1);
  });

  it('R2: handler receives the event it was processed with', async () => {
    const seen: unknown[] = [];
    const process = createProcessor(async (event) => {
      seen.push(event);
    });
    const event = { id: 'evt_1', payload: { amount: 10 } };
    await process(event);
    expect(seen).toEqual([event]);
  });

  it('R4: a second sequential call for the same id resolves to "duplicate" and does not run the handler', async () => {
    let runs = 0;
    const process = createProcessor(async () => {
      runs++;
    });
    await process({ id: 'evt_1' });
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    expect(runs).toBe(1);
  });

  it('R4: many repeated deliveries after success are all "duplicate" and the handler runs once', async () => {
    let runs = 0;
    const process = createProcessor(async () => {
      runs++;
    });
    await process({ id: 'evt_1' });
    for (let i = 0; i < 5; i++) {
      await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    }
    expect(runs).toBe(1);
  });

  it('R5: different event ids are each processed once', async () => {
    let runs = 0;
    const process = createProcessor(async () => {
      runs++;
    });
    await expect(process({ id: 'evt_a' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_b' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_a' })).resolves.toBe('duplicate');
    await expect(process({ id: 'evt_b' })).resolves.toBe('duplicate');
    expect(runs).toBe(2);
  });

  it('R6: when the handler fails, the caller receives the handler\'s error', async () => {
    const boom = new Error('card declined');
    const process = createProcessor(async () => {
      throw boom;
    });
    await expect(process({ id: 'evt_1' })).rejects.toBe(boom);
  });

  it('R6/R8: a handler failure never resolves as "processed"', async () => {
    const process = createProcessor(async () => {
      throw new Error('fail');
    });
    let result: unknown = 'not called';
    try {
      result = await process({ id: 'evt_1' });
    } catch {
      result = 'rejected';
    }
    expect(result).toBe('rejected');
  });

  it('R6: a non-Error value thrown by the handler is passed through to the caller unchanged', async () => {
    const thrown = { code: 'E_PAYMENT' };
    const process = createProcessor(async () => {
      throw thrown;
    });
    await expect(process({ id: 'evt_1' })).rejects.toBe(thrown);
  });

  it('R7: after a failure, a redelivery runs the handler again and can resolve to "processed"', async () => {
    let runs = 0;
    const process = createProcessor(async () => {
      runs++;
      if (runs === 1) throw new Error('transient');
    });
    await expect(process({ id: 'evt_1' })).rejects.toThrow('transient');
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    expect(runs).toBe(2);
  });

  it('R7/R8: a redelivery after a failure that fails again still rejects, and the handler runs each time', async () => {
    let runs = 0;
    const process = createProcessor(async () => {
      runs++;
      throw new Error('still failing');
    });
    await expect(process({ id: 'evt_1' })).rejects.toThrow('still failing');
    await expect(process({ id: 'evt_1' })).rejects.toThrow('still failing');
    expect(runs).toBe(2);
  });

  it('R7 then R4: after a failed attempt and a successful redelivery, further deliveries are "duplicate"', async () => {
    let runs = 0;
    const process = createProcessor(async () => {
      runs++;
      if (runs === 1) throw new Error('transient');
    });
    await expect(process({ id: 'evt_1' })).rejects.toThrow('transient');
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    expect(runs).toBe(2);
  });

  it('R5: a failure for one id does not affect a different id', async () => {
    const process = createProcessor(async (event) => {
      if (event.id === 'evt_bad') throw new Error('bad');
    });
    await expect(process({ id: 'evt_bad' })).rejects.toThrow('bad');
    await expect(process({ id: 'evt_good' })).resolves.toBe('processed');
  });

  it('R9: concurrent calls during a successful in-flight run: one "processed", the rest "duplicate", handler runs once', async () => {
    let runs = 0;
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const process = createProcessor(async () => {
      runs++;
      await gate;
    });
    const calls = [
      process({ id: 'evt_1' }),
      process({ id: 'evt_1' }),
      process({ id: 'evt_1' }),
    ];
    release();
    const results = await Promise.all(calls);
    expect(runs).toBe(1);
    expect(results.filter((r) => r === 'processed')).toHaveLength(1);
    expect(results.filter((r) => r === 'duplicate')).toHaveLength(2);
  });

  it('R9: concurrent calls during a failing in-flight run all reject with the same error, handler runs once', async () => {
    let runs = 0;
    const boom = new Error('boom');
    let fail!: () => void;
    const gate = new Promise<void>((resolve) => (fail = resolve));
    const process = createProcessor(async () => {
      runs++;
      await gate;
      throw boom;
    });
    const calls = [
      process({ id: 'evt_1' }),
      process({ id: 'evt_1' }),
      process({ id: 'evt_1' }),
    ];
    fail();
    const settled = await Promise.allSettled(calls);
    expect(runs).toBe(1);
    for (const s of settled) {
      expect(s.status).toBe('rejected');
      if (s.status === 'rejected') expect(s.reason).toBe(boom);
    }
  });

  it('R9/R7: after concurrent callers were rejected, a later redelivery runs the handler again', async () => {
    let runs = 0;
    let fail!: () => void;
    const gate = new Promise<void>((resolve) => (fail = resolve));
    const process = createProcessor(async () => {
      runs++;
      if (runs === 1) {
        await gate;
        throw new Error('first attempt failed');
      }
    });
    const calls = [process({ id: 'evt_1' }), process({ id: 'evt_1' })];
    fail();
    await Promise.allSettled(calls);
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    expect(runs).toBe(2);
  });

  it('R10: a synchronous handler that returns void works', async () => {
    let runs = 0;
    const handler: Handler = () => {
      runs++;
    };
    const process = createProcessor(handler);
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    expect(runs).toBe(1);
  });

  it('R11: a handler that throws synchronously rejects process() instead of throwing', async () => {
    const boom = new Error('sync boom');
    const process = createProcessor(() => {
      throw boom;
    });
    let thrownSync = false;
    let promise: Promise<unknown> | undefined;
    try {
      promise = process({ id: 'evt_1' });
    } catch {
      thrownSync = true;
    }
    expect(thrownSync).toBe(false);
    await expect(promise).rejects.toBe(boom);
  });

  it('R12: a handler that re-enters process() for the same id before its first await does not run the handler twice', async () => {
    let runs = 0;
    let process: Processor | undefined;
    const handler: Handler = async (event) => {
      runs++;
      if (runs === 1) {
        // Re-entrant delivery of the same event while the first attempt is starting.
        await process!(event);
      }
    };
    process = createProcessor(handler);
    await process({ id: 'evt_1' });
    expect(runs).toBe(1);
  });
});

/*
 * Reviewer notes (not tests):
 *  - Memory: successful ids are kept in the Map forever. SPEC.md sets no retention limit,
 *    so this is only a note, not a tested requirement.
 *  - Event ids are used as Map keys as given; SPEC.md does not define id validation.
 */
