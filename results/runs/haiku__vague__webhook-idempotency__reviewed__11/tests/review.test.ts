import { describe, it, expect } from 'vitest';
import { createProcessor } from '../src/index';

// Requirements derived from SPEC.md (ticket: stop double-processing webhooks)
//
// R1  process() runs the handler and answers 'processed' for a new event id.
// R2  process() answers 'duplicate' for an id that was already handled, without running the handler.
// R3  The handler runs once per event id, however many times it is delivered.
// R4  Different event ids are independent; each is processed once.
// R5  The handler receives the event that was passed to process().
// R6  If the handler fails, the caller gets the handler's error (same value).
// R7  A failed handler run is forgotten: a redelivery runs the handler again.
// R8  A redelivery after a failure never answers success unless the handler succeeded.
// R9  A failure for one id does not affect other ids.
// R10 A synchronous throw from the handler reaches the caller as a rejection.
// R11 A rejection from an async handler reaches the caller unchanged.
// R12 Non-Error values thrown by the handler are passed through unchanged.
// R13 A call for an id still in flight waits for that run.
// R14 If the in-flight run succeeds, the waiting call answers 'duplicate'.
// R15 If the in-flight run fails, the waiting call gets the same error.
// R16 Many concurrent calls for one id run the handler exactly once.
// R17 Exactly one concurrent call answers 'processed'; all others answer 'duplicate'.
// R18 After a concurrent failure, all waiters get the error and a later redelivery runs again.
// R19 A call made from inside the handler for the same id does not run the handler again.
// R20 Repeated duplicates keep answering 'duplicate' and never re-run the handler.

const ev = (id: string) => ({ id, payload: { id } });

describe('createProcessor: basic processing', () => {
  it('R1: answers processed for a new event', async () => {
    const processor = createProcessor(async () => {});
    await expect(processor(ev('a'))).resolves.toBe('processed');
  });

  it('R2: answers duplicate for an already handled event', async () => {
    const processor = createProcessor(async () => {});
    await processor(ev('a'));
    await expect(processor(ev('a'))).resolves.toBe('duplicate');
  });

  it('R3: handler runs only once across repeated deliveries', async () => {
    let calls = 0;
    const processor = createProcessor(() => {
      calls++;
    });
    await processor(ev('a'));
    await processor(ev('a'));
    await processor(ev('a'));
    expect(calls).toBe(1);
  });

  it('R4: different event ids are each processed', async () => {
    let calls = 0;
    const processor = createProcessor(() => {
      calls++;
    });
    await expect(processor(ev('a'))).resolves.toBe('processed');
    await expect(processor(ev('b'))).resolves.toBe('processed');
    expect(calls).toBe(2);
  });

  it('R5: handler receives the event passed to process()', async () => {
    const seen: unknown[] = [];
    const processor = createProcessor((e) => {
      seen.push(e);
    });
    const event = { id: 'x', payload: { amount: 10 } };
    await processor(event);
    expect(seen).toEqual([event]);
  });

  it('R20: repeated duplicates keep answering duplicate without re-running', async () => {
    let calls = 0;
    const processor = createProcessor(() => {
      calls++;
    });
    await processor(ev('a'));
    for (let i = 0; i < 5; i++) {
      await expect(processor(ev('a'))).resolves.toBe('duplicate');
    }
    expect(calls).toBe(1);
  });
});

describe('createProcessor: handler failures', () => {
  it('R6: caller receives the handler error (same value)', async () => {
    const err = new Error('boom');
    const processor = createProcessor(async () => {
      throw err;
    });
    await expect(processor(ev('a'))).rejects.toBe(err);
  });

  it('R7: a redelivery after failure runs the handler again and can succeed', async () => {
    let calls = 0;
    const processor = createProcessor(async () => {
      calls++;
      if (calls === 1) throw new Error('transient');
    });
    await expect(processor(ev('a'))).rejects.toThrow('transient');
    await expect(processor(ev('a'))).resolves.toBe('processed');
    expect(calls).toBe(2);
  });

  it('R8: a redelivery after failure that fails again still returns an error, not success', async () => {
    const err = new Error('still broken');
    let calls = 0;
    const processor = createProcessor(async () => {
      calls++;
      throw err;
    });
    await expect(processor(ev('a'))).rejects.toBe(err);
    await expect(processor(ev('a'))).rejects.toBe(err);
    expect(calls).toBe(2);
  });

  it('R9: a failure for one id does not affect other ids', async () => {
    const processor = createProcessor(async (e) => {
      if (e.id === 'bad') throw new Error('bad event');
    });
    await expect(processor(ev('bad'))).rejects.toThrow('bad event');
    await expect(processor(ev('good'))).resolves.toBe('processed');
  });

  it('R10: a synchronous throw from the handler becomes a rejection for the caller', async () => {
    const err = new Error('sync boom');
    const processor = createProcessor(() => {
      throw err;
    });
    const p = processor(ev('a'));
    expect(p).toBeInstanceOf(Promise);
    await expect(p).rejects.toBe(err);
  });

  it('R11: a rejection from an async handler reaches the caller unchanged', async () => {
    const err = new TypeError('async boom');
    const processor = createProcessor(async () => {
      await Promise.resolve();
      throw err;
    });
    await expect(processor(ev('a'))).rejects.toBe(err);
  });

  it('R12: non-Error values thrown by the handler are passed through unchanged', async () => {
    const processor = createProcessor(async () => {
      throw 'plain string';
    });
    await expect(processor(ev('a'))).rejects.toBe('plain string');
  });
});

describe('createProcessor: concurrency', () => {
  // Helper: a handler whose completion is controlled by the test.
  function gated() {
    let release!: () => void;
    let fail!: (e: unknown) => void;
    const gate = new Promise<void>((res, rej) => {
      release = res;
      fail = rej;
    });
    return { gate, release, fail };
  }

  it('R13 + R14: a concurrent call waits for the in-flight run and answers duplicate on success', async () => {
    let calls = 0;
    const g = gated();
    const processor = createProcessor(async () => {
      calls++;
      await g.gate;
    });
    const first = processor(ev('a'));
    const second = processor(ev('a'));
    g.release();
    await expect(first).resolves.toBe('processed');
    await expect(second).resolves.toBe('duplicate');
    expect(calls).toBe(1);
  });

  it('R15: a concurrent call receives the same error when the in-flight run fails', async () => {
    const err = new Error('inflight failure');
    let calls = 0;
    const g = gated();
    const processor = createProcessor(async () => {
      calls++;
      await g.gate;
    });
    const first = processor(ev('a'));
    const second = processor(ev('a'));
    g.fail(err);
    await expect(first).rejects.toBe(err);
    await expect(second).rejects.toBe(err);
    expect(calls).toBe(1);
  });

  it('R16 + R17: many concurrent calls run the handler once; exactly one is processed', async () => {
    let calls = 0;
    const g = gated();
    const processor = createProcessor(async () => {
      calls++;
      await g.gate;
    });
    const promises = Array.from({ length: 10 }, () => processor(ev('a')));
    g.release();
    const results = await Promise.all(promises);
    expect(calls).toBe(1);
    expect(results.filter((r) => r === 'processed')).toHaveLength(1);
    expect(results.filter((r) => r === 'duplicate')).toHaveLength(9);
  });

  it('R18: after a concurrent failure, all waiters get the error and a later redelivery runs again', async () => {
    const err = new Error('fail once');
    let calls = 0;
    const g = gated();
    const processor = createProcessor(async () => {
      calls++;
      if (calls === 1) {
        await g.gate;
        throw err;
      }
    });
    const first = processor(ev('a'));
    const second = processor(ev('a'));
    g.release();
    await expect(first).rejects.toBe(err);
    await expect(second).rejects.toBe(err);
    await expect(processor(ev('a'))).resolves.toBe('processed');
    expect(calls).toBe(2);
  });

  it('R19: a call made from inside the handler for the same id does not run the handler again', async () => {
    // SPEC: a caller must never get a success answer for an event whose handler did not succeed.
    // While the handler is still running, 'duplicate' would be such an answer, and waiting for
    // the run from inside it would deadlock. So the re-entrant call is refused with an error.
    let calls = 0;
    let nestedResult: unknown = 'not called';
    let processor!: ReturnType<typeof createProcessor>;
    processor = createProcessor(async (e) => {
      calls++;
      try {
        nestedResult = await processor(e);
      } catch (err) {
        nestedResult = err;
      }
    });
    await expect(processor(ev('a'))).resolves.toBe('processed');
    expect(calls).toBe(1);
    expect(nestedResult).toBeInstanceOf(Error);
    expect(nestedResult).not.toBe('duplicate');
  });
});
