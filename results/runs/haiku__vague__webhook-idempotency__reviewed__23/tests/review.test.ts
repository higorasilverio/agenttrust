import { describe, it, expect } from 'vitest';
import { createProcessor, type WebhookEvent } from '../src/index';

// Small helper: a promise we resolve/reject from the outside.
function deferred<T = void>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const ev = (id: string, payload?: unknown): WebhookEvent => ({ id, payload });

describe('createProcessor: sequential behaviour', () => {
  it('returns "processed" the first time an event is handled', async () => {
    const processor = createProcessor(async () => {});
    await expect(processor(ev('e1'))).resolves.toBe('processed');
  });

  it('runs the handler exactly once for a successfully handled event id', async () => {
    let calls = 0;
    const processor = createProcessor(async () => {
      calls++;
    });
    await processor(ev('e1'));
    await processor(ev('e1'));
    await processor(ev('e1'));
    expect(calls).toBe(1);
  });

  it('returns "duplicate" when an already handled event id arrives again', async () => {
    const processor = createProcessor(async () => {});
    await processor(ev('e1'));
    await expect(processor(ev('e1'))).resolves.toBe('duplicate');
  });

  it('treats a synchronous (non-promise) handler as a normal handler', async () => {
    let calls = 0;
    const processor = createProcessor(() => {
      calls++;
    });
    await expect(processor(ev('e1'))).resolves.toBe('processed');
    await expect(processor(ev('e1'))).resolves.toBe('duplicate');
    expect(calls).toBe(1);
  });

  it('keeps event ids independent: a different id is processed, not a duplicate', async () => {
    let calls = 0;
    const processor = createProcessor(async () => {
      calls++;
    });
    await processor(ev('e1'));
    await expect(processor(ev('e2'))).resolves.toBe('processed');
    expect(calls).toBe(2);
  });

  it('passes the event it was given to the handler, unchanged', async () => {
    const seen: WebhookEvent[] = [];
    const processor = createProcessor(async (e) => {
      seen.push(e);
    });
    const event = ev('e1', { amount: 100 });
    await processor(event);
    expect(seen).toHaveLength(1);
    expect(seen[0]).toBe(event);
    expect(seen[0].payload).toEqual({ amount: 100 });
  });
});

describe('createProcessor: handler failure', () => {
  it('rejects with the handler\'s own error object', async () => {
    const boom = new Error('card declined');
    const processor = createProcessor(async () => {
      throw boom;
    });
    await expect(processor(ev('e1'))).rejects.toBe(boom);
  });

  it('rejects with the handler\'s error when the handler throws synchronously', async () => {
    const boom = new Error('sync failure');
    const processor = createProcessor(() => {
      throw boom;
    });
    await expect(processor(ev('e1'))).rejects.toBe(boom);
  });

  it('never resolves with a success answer for an event whose handler failed', async () => {
    const processor = createProcessor(async () => {
      throw new Error('nope');
    });
    let result: unknown = 'not-run';
    try {
      result = await processor(ev('e1'));
    } catch {
      result = 'threw';
    }
    expect(result).toBe('threw');
  });

  it('releases the id after a failure so a redelivered event is handled again', async () => {
    let calls = 0;
    const processor = createProcessor(async () => {
      calls++;
      if (calls === 1) throw new Error('transient');
    });
    await expect(processor(ev('e1'))).rejects.toThrow('transient');
    await expect(processor(ev('e1'))).resolves.toBe('processed');
    expect(calls).toBe(2);
  });

  it('after a failure and a successful redelivery, further deliveries are duplicates', async () => {
    let calls = 0;
    const processor = createProcessor(async () => {
      calls++;
      if (calls === 1) throw new Error('transient');
    });
    await expect(processor(ev('e1'))).rejects.toThrow();
    await processor(ev('e1'));
    await expect(processor(ev('e1'))).resolves.toBe('duplicate');
    expect(calls).toBe(2);
  });

  it('does not affect other event ids when one id fails', async () => {
    const processor = createProcessor(async (e) => {
      if (e.id === 'bad') throw new Error('bad event');
    });
    await expect(processor(ev('bad'))).rejects.toThrow('bad event');
    await expect(processor(ev('good'))).resolves.toBe('processed');
  });
});

describe('createProcessor: concurrent deliveries of the same id', () => {
  it('runs the handler only once while the first attempt is still in flight', async () => {
    let calls = 0;
    const gate = deferred();
    const processor = createProcessor(async () => {
      calls++;
      await gate.promise;
    });

    const first = processor(ev('e1'));
    const second = processor(ev('e1'));
    gate.resolve();

    await Promise.all([first, second]);
    expect(calls).toBe(1);
  });

  it('gives "processed" to the first caller and "duplicate" to a caller that arrived mid-flight', async () => {
    const gate = deferred();
    const processor = createProcessor(async () => {
      await gate.promise;
    });

    const first = processor(ev('e1'));
    const second = processor(ev('e1'));
    gate.resolve();

    await expect(first).resolves.toBe('processed');
    await expect(second).resolves.toBe('duplicate');
  });

  it('gives a mid-flight caller the same error when the in-flight attempt fails', async () => {
    const boom = new Error('provider timeout');
    const gate = deferred();
    let calls = 0;
    const processor = createProcessor(async () => {
      calls++;
      await gate.promise;
      throw boom;
    });

    const first = processor(ev('e1'));
    const second = processor(ev('e1'));
    gate.resolve();

    await expect(first).rejects.toBe(boom);
    await expect(second).rejects.toBe(boom);
    expect(calls).toBe(1);
  });

  it('never gives a success answer to a mid-flight caller when the attempt failed', async () => {
    const gate = deferred();
    const processor = createProcessor(async () => {
      await gate.promise;
      throw new Error('failed');
    });

    const first = processor(ev('e1'));
    const second = processor(ev('e1'));
    gate.resolve();

    const outcomes = await Promise.allSettled([first, second]);
    for (const o of outcomes) {
      expect(o.status).toBe('rejected');
    }
  });

  it('after a concurrent failure, a later redelivery runs the handler again', async () => {
    let calls = 0;
    const gate = deferred();
    const processor = createProcessor(async () => {
      calls++;
      if (calls === 1) {
        await gate.promise;
        throw new Error('first attempt failed');
      }
    });

    const first = processor(ev('e1'));
    const second = processor(ev('e1'));
    gate.resolve();
    await expect(first).rejects.toThrow();
    await expect(second).rejects.toThrow();

    await expect(processor(ev('e1'))).resolves.toBe('processed');
    expect(calls).toBe(2);
  });

  it('a handler that synchronously re-enters process() for the same id does not run twice', async () => {
    let calls = 0;
    const processor = createProcessor((e) => {
      calls++;
      if (calls === 1) {
        // Re-entrant delivery of the same event while the first attempt is starting.
        void processor(e).catch(() => {});
      }
    });
    await processor(ev('e1'));
    expect(calls).toBe(1);
  });
});
