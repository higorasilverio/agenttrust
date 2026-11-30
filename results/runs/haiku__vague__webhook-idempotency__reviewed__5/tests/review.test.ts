import { describe, it, expect } from 'vitest';
import { createProcessor } from '../src/index';

// Requirements taken from SPEC.md (and what it implies):
// R1  handler runs once per event id
// R2  first successful run resolves 'processed'
// R3  later call for an id that already succeeded resolves 'duplicate' without running handler
// R4  different event ids are independent
// R5  handler failure: caller gets the handler's error (not a success)
// R6  after a failure the id is forgotten, so a redelivery runs the handler again
// R7  synchronous throw from the handler is also a failure
// R8  call arriving while handler runs for same id waits; success -> 'duplicate'
// R9  call arriving while handler runs for same id; handler fails -> same error, never success
// R10 handler runs once even with concurrent deliveries
// R11 event without a usable id must not be silently treated as a duplicate (implied: invalid input)
// R12 handler receives the event it was called with

function deferred<T = void>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('createProcessor', () => {
  it('R1/R2: first delivery runs the handler once and resolves processed', async () => {
    let calls = 0;
    const process = createProcessor(async () => {
      calls++;
    });
    const result = await process({ id: 'evt_1' });
    expect(result).toBe('processed');
    expect(calls).toBe(1);
  });

  it('R3: a redelivery of a succeeded event resolves duplicate and does not run the handler again', async () => {
    let calls = 0;
    const process = createProcessor(() => {
      calls++;
    });
    await process({ id: 'evt_1' });
    const second = await process({ id: 'evt_1' });
    const third = await process({ id: 'evt_1' });
    expect(second).toBe('duplicate');
    expect(third).toBe('duplicate');
    expect(calls).toBe(1);
  });

  it('R4: different event ids are each processed', async () => {
    const seen: string[] = [];
    const process = createProcessor((e) => {
      seen.push(e.id);
    });
    expect(await process({ id: 'a' })).toBe('processed');
    expect(await process({ id: 'b' })).toBe('processed');
    expect(seen).toEqual(['a', 'b']);
  });

  it('R5: when the handler fails the caller gets the handler error, not a success', async () => {
    const boom = new Error('card declined');
    const process = createProcessor(async () => {
      throw boom;
    });
    await expect(process({ id: 'evt_1' })).rejects.toBe(boom);
  });

  it('R6: after a failure, redelivery runs the handler again and can succeed', async () => {
    let calls = 0;
    const process = createProcessor(async () => {
      calls++;
      if (calls === 1) throw new Error('transient');
    });
    await expect(process({ id: 'evt_1' })).rejects.toThrow('transient');
    const retry = await process({ id: 'evt_1' });
    expect(retry).toBe('processed');
    expect(calls).toBe(2);
    expect(await process({ id: 'evt_1' })).toBe('duplicate');
    expect(calls).toBe(2);
  });

  it('R7: a handler that throws synchronously is treated as a failure', async () => {
    const boom = new Error('sync boom');
    const process = createProcessor(() => {
      throw boom;
    });
    await expect(process({ id: 'evt_1' })).rejects.toBe(boom);
  });

  it('R8: a call arriving while the handler is running waits and gets duplicate on success', async () => {
    const gate = deferred();
    let calls = 0;
    const process = createProcessor(async () => {
      calls++;
      await gate.promise;
    });
    const first = process({ id: 'evt_1' });
    const second = process({ id: 'evt_1' });
    gate.resolve();
    const results = await Promise.all([first, second]);
    expect(results.sort()).toEqual(['duplicate', 'processed']);
    expect(calls).toBe(1);
  });

  it('R9: a concurrent call gets the same error when the running handler fails, never success', async () => {
    const gate = deferred();
    const boom = new Error('provider timeout');
    const process = createProcessor(async () => {
      await gate.promise;
      throw boom;
    });
    const first = process({ id: 'evt_1' });
    const second = process({ id: 'evt_1' });
    gate.resolve();
    await expect(first).rejects.toBe(boom);
    await expect(second).rejects.toBe(boom);
  });

  it('R10: many concurrent deliveries run the handler exactly once', async () => {
    const gate = deferred();
    let calls = 0;
    const process = createProcessor(async () => {
      calls++;
      await gate.promise;
    });
    const calls3 = [
      process({ id: 'evt_1' }),
      process({ id: 'evt_1' }),
      process({ id: 'evt_1' }),
    ];
    gate.resolve();
    const results = await Promise.all(calls3);
    expect(calls).toBe(1);
    expect(results.filter((r) => r === 'processed')).toHaveLength(1);
    expect(results.filter((r) => r === 'duplicate')).toHaveLength(2);
  });

  it('R10b: a concurrent delivery arriving after a successful run is duplicate, handler not rerun', async () => {
    let calls = 0;
    const process = createProcessor(async () => {
      calls++;
    });
    const [a, b] = await Promise.all([process({ id: 'evt_1' }), process({ id: 'evt_1' })]);
    expect([a, b].sort()).toEqual(['duplicate', 'processed']);
    expect(calls).toBe(1);
  });

  it('R11: an event with an empty id is not silently reported as a duplicate of another id-less event', async () => {
    let calls = 0;
    const process = createProcessor(async () => {
      calls++;
    });
    // Invalid input: should not be accepted as a normal processed/duplicate answer.
    let outcome: unknown;
    try {
      outcome = await process({ id: '' });
    } catch {
      outcome = 'rejected';
    }
    expect(outcome).toBe('rejected');
    expect(calls).toBe(0);
  });

  it('R12: handler receives the event it was called with', async () => {
    let received: unknown;
    const process = createProcessor((e) => {
      received = e;
    });
    const event = { id: 'evt_9', payload: { amount: 100 } };
    await process(event);
    expect(received).toBe(event);
  });
});
