import { describe, it, expect } from 'vitest';
import { createProcessor } from '../src/index';

// Requirements from SPEC.md (and the implied ones from the doc comment):
// R1  handler runs once per event id
// R2  first successful call answers 'processed'
// R3  later calls for a handled event answer 'duplicate'
// R4  different event ids are independent
// R5  handler's error is re-thrown to the caller
// R6  failed event is NOT recorded; redelivery runs the handler again
// R7  a caller never gets a success answer when the handler failed
// R8  concurrent calls for an in-flight event wait for that attempt
// R9  concurrent calls: success -> one 'processed', rest 'duplicate'
// R10 concurrent calls: failure -> all receive the same error, handler ran once
// R11 a sync-throwing handler is reported as a rejection, not a sync throw
// R12 the handler receives the event
// R13 a failure for one id does not affect other ids
// R14 non-Error rejection values reach the caller unchanged

const deferred = () => {
  let resolve!: () => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

describe('createProcessor', () => {
  it('R1: runs the handler once for repeated calls with the same id', async () => {
    let calls = 0;
    const process = createProcessor(async () => {
      calls++;
    });
    await process({ id: 'evt_1' });
    await process({ id: 'evt_1' });
    await process({ id: 'evt_1' });
    expect(calls).toBe(1);
  });

  it("R2: answers 'processed' when the handler runs successfully", async () => {
    const process = createProcessor(async () => {});
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
  });

  it("R3: answers 'duplicate' for an event that was already handled", async () => {
    const process = createProcessor(async () => {});
    await process({ id: 'evt_1' });
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
  });

  it('R4: different event ids are each processed', async () => {
    let calls = 0;
    const process = createProcessor(async () => {
      calls++;
    });
    await expect(process({ id: 'a' })).resolves.toBe('processed');
    await expect(process({ id: 'b' })).resolves.toBe('processed');
    expect(calls).toBe(2);
  });

  it("R5: re-throws the handler's error to the caller", async () => {
    const boom = new Error('card declined');
    const process = createProcessor(async () => {
      throw boom;
    });
    await expect(process({ id: 'evt_1' })).rejects.toBe(boom);
  });

  it('R6: a failed event is not recorded, so a redelivery runs the handler again', async () => {
    let attempts = 0;
    const process = createProcessor(async () => {
      attempts++;
      if (attempts === 1) throw new Error('transient');
    });
    await expect(process({ id: 'evt_1' })).rejects.toThrow('transient');
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    expect(attempts).toBe(2);
  });

  it('R7: never answers success for an event whose handler failed', async () => {
    const process = createProcessor(async () => {
      throw new Error('fail');
    });
    let result: unknown = 'no-result';
    try {
      result = await process({ id: 'evt_1' });
    } catch {
      // expected
    }
    expect(result).toBe('no-result');
  });

  it('R8: a concurrent call waits for the in-flight attempt and does not run the handler again', async () => {
    let calls = 0;
    const gate = deferred();
    const process = createProcessor(async () => {
      calls++;
      await gate.promise;
    });
    const first = process({ id: 'evt_1' });
    const second = process({ id: 'evt_1' });
    gate.resolve();
    await Promise.all([first, second]);
    expect(calls).toBe(1);
  });

  it("R9: concurrent calls yield one 'processed' and one 'duplicate' when the handler succeeds", async () => {
    const gate = deferred();
    const process = createProcessor(async () => {
      await gate.promise;
    });
    const first = process({ id: 'evt_1' });
    const second = process({ id: 'evt_1' });
    gate.resolve();
    const results = await Promise.all([first, second]);
    expect([...results].sort()).toEqual(['duplicate', 'processed']);
  });

  it('R10: concurrent calls all receive the same error when the handler fails, and the handler ran once', async () => {
    const boom = new Error('provider timeout');
    let calls = 0;
    const gate = deferred();
    const process = createProcessor(async () => {
      calls++;
      await gate.promise;
      throw boom;
    });
    const first = process({ id: 'evt_1' });
    const second = process({ id: 'evt_1' });
    gate.resolve();
    await expect(first).rejects.toBe(boom);
    await expect(second).rejects.toBe(boom);
    expect(calls).toBe(1);
  });

  it('R10b: after a concurrent failure the event is still not recorded and a later call runs the handler', async () => {
    let calls = 0;
    const gate = deferred();
    const process = createProcessor(async () => {
      calls++;
      if (calls === 1) {
        await gate.promise;
        throw new Error('fail once');
      }
    });
    const first = process({ id: 'evt_1' });
    const second = process({ id: 'evt_1' });
    gate.resolve();
    await expect(first).rejects.toThrow('fail once');
    await expect(second).rejects.toThrow('fail once');
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    expect(calls).toBe(2);
  });

  it('R11: a handler that throws synchronously yields a rejection, not a synchronous throw', async () => {
    const process = createProcessor(() => {
      throw new Error('sync boom');
    });
    let threw = false;
    let promise: Promise<unknown> | undefined;
    try {
      promise = process({ id: 'evt_1' });
    } catch {
      threw = true;
    }
    expect(threw).toBe(false);
    await expect(promise).rejects.toThrow('sync boom');
  });

  it('R12: the handler receives the event', async () => {
    let seen: unknown;
    const process = createProcessor((event) => {
      seen = event;
    });
    const event = { id: 'evt_42', payload: { amount: 10 } };
    await process(event);
    expect(seen).toBe(event);
  });

  it('R13: a failure for one id does not block or affect another id', async () => {
    const process = createProcessor(async (event) => {
      if (event.id === 'bad') throw new Error('bad event');
    });
    await expect(process({ id: 'bad' })).rejects.toThrow('bad event');
    await expect(process({ id: 'good' })).resolves.toBe('processed');
  });

  it('R14: a non-Error rejection value reaches the caller unchanged', async () => {
    const process = createProcessor(async () => {
      throw 'string failure';
    });
    await expect(process({ id: 'evt_1' })).rejects.toBe('string failure');
  });
});
