import { describe, it, expect } from 'vitest';
import { createProcessor, type WebhookEvent } from '../src/index';

// Helper: a promise whose resolution/rejection the test controls.
function deferred<T = void>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

// Let pending microtasks/tasks run.
const flush = () => new Promise((r) => setTimeout(r, 0));

const ev = (id: string): WebhookEvent => ({ id, payload: { id } });

describe('SPEC: handler runs once per event id', () => {
  it('first delivery runs the handler exactly once', async () => {
    let calls = 0;
    const process = createProcessor(async () => {
      calls++;
    });
    await process(ev('evt_1'));
    expect(calls).toBe(1);
  });

  it('a repeated delivery of the same id does not run the handler again', async () => {
    let calls = 0;
    const process = createProcessor(async () => {
      calls++;
    });
    await process(ev('evt_1'));
    await process(ev('evt_1'));
    await process(ev('evt_1'));
    expect(calls).toBe(1);
  });

  it('different event ids are each processed', async () => {
    const seen: string[] = [];
    const process = createProcessor(async (e) => {
      seen.push(e.id);
    });
    await process(ev('evt_a'));
    await process(ev('evt_b'));
    expect(seen).toEqual(['evt_a', 'evt_b']);
  });

  it('handler receives the event object that was passed in', async () => {
    let received: WebhookEvent | undefined;
    const process = createProcessor((e) => {
      received = e;
    });
    const event = ev('evt_payload');
    await process(event);
    expect(received).toBe(event);
  });

  it('a synchronous (non-async) handler is supported', async () => {
    let calls = 0;
    const process = createProcessor(() => {
      calls++;
    });
    await expect(process(ev('evt_sync'))).resolves.toBe('processed');
    await expect(process(ev('evt_sync'))).resolves.toBe('duplicate');
    expect(calls).toBe(1);
  });
});

describe('SPEC: return values', () => {
  it("answers 'processed' when the handler ran", async () => {
    const process = createProcessor(async () => {});
    await expect(process(ev('evt_1'))).resolves.toBe('processed');
  });

  it("answers 'duplicate' when the event was already handled", async () => {
    const process = createProcessor(async () => {});
    await process(ev('evt_1'));
    await expect(process(ev('evt_1'))).resolves.toBe('duplicate');
  });
});

describe('SPEC: handler failure', () => {
  it("the caller receives the handler's error (same object)", async () => {
    const boom = new Error('card declined');
    const process = createProcessor(async () => {
      throw boom;
    });
    await expect(process(ev('evt_1'))).rejects.toBe(boom);
  });

  it('a synchronously throwing handler rejects the promise instead of throwing', async () => {
    const boom = new Error('sync boom');
    const process = createProcessor(() => {
      throw boom;
    });
    let result: unknown;
    try {
      result = await process(ev('evt_1'));
    } catch (e) {
      result = e;
    }
    expect(result).toBe(boom);
  });

  it('non-Error rejection values are propagated unchanged', async () => {
    const process = createProcessor(async () => {
      throw 'string failure';
    });
    await expect(process(ev('evt_1'))).rejects.toBe('string failure');
  });

  it('a failed event is not reported as processed or duplicate', async () => {
    const process = createProcessor(async () => {
      throw new Error('fail');
    });
    const outcome = await process(ev('evt_1')).then(
      (r) => ({ ok: true as const, r }),
      () => ({ ok: false as const }),
    );
    expect(outcome.ok).toBe(false);
  });

  it('after a failure, a redelivery runs the handler again and can succeed', async () => {
    let calls = 0;
    const process = createProcessor(async () => {
      calls++;
      if (calls === 1) throw new Error('transient');
    });
    await expect(process(ev('evt_1'))).rejects.toThrow('transient');
    await expect(process(ev('evt_1'))).resolves.toBe('processed');
    expect(calls).toBe(2);
  });

  it('after a failure then success, further deliveries are duplicates', async () => {
    let calls = 0;
    const process = createProcessor(async () => {
      calls++;
      if (calls === 1) throw new Error('transient');
    });
    await expect(process(ev('evt_1'))).rejects.toThrow();
    await process(ev('evt_1'));
    await expect(process(ev('evt_1'))).resolves.toBe('duplicate');
    expect(calls).toBe(2);
  });

  it('a failure for one event does not block other events', async () => {
    const process = createProcessor(async (e) => {
      if (e.id === 'bad') throw new Error('bad event');
    });
    await expect(process(ev('bad'))).rejects.toThrow('bad event');
    await expect(process(ev('good'))).resolves.toBe('processed');
  });
});

describe('SPEC: concurrent deliveries of the same event', () => {
  it('two concurrent deliveries run the handler only once', async () => {
    let calls = 0;
    const gate = deferred();
    const process = createProcessor(async () => {
      calls++;
      await gate.promise;
    });
    const first = process(ev('evt_1'));
    const second = process(ev('evt_1'));
    await flush();
    gate.resolve();
    const results = await Promise.all([first, second]);
    expect(calls).toBe(1);
    expect(results.filter((r) => r === 'processed')).toHaveLength(1);
    expect(results.filter((r) => r === 'duplicate')).toHaveLength(1);
  });

  it('many concurrent deliveries run the handler only once', async () => {
    let calls = 0;
    const gate = deferred();
    const process = createProcessor(async () => {
      calls++;
      await gate.promise;
    });
    const all = Array.from({ length: 10 }, () => process(ev('evt_1')));
    await flush();
    gate.resolve();
    await Promise.all(all);
    expect(calls).toBe(1);
  });

  it('a concurrent duplicate of a failing handler does not report success', async () => {
    const boom = new Error('fail while in flight');
    const gate = deferred();
    const process = createProcessor(async () => {
      await gate.promise;
      throw boom;
    });
    const first = process(ev('evt_1'));
    const second = process(ev('evt_1'));
    await flush();
    gate.reject(boom);
    await expect(first).rejects.toBe(boom);
    await expect(second).rejects.toBe(boom);
  });

  it('a concurrent duplicate of a failed run can be retried successfully later', async () => {
    let calls = 0;
    const gate = deferred();
    const process = createProcessor(async () => {
      calls++;
      if (calls === 1) {
        await gate.promise;
        throw new Error('fail');
      }
    });
    const first = process(ev('evt_1'));
    const second = process(ev('evt_1'));
    await flush();
    gate.reject(new Error('fail'));
    await expect(first).rejects.toThrow();
    await expect(second).rejects.toThrow();
    await expect(process(ev('evt_1'))).resolves.toBe('processed');
    expect(calls).toBe(2);
  });

  it('a delivery arriving after the handler succeeded is a duplicate, even if concurrent with completion', async () => {
    let calls = 0;
    const process = createProcessor(async () => {
      calls++;
    });
    const first = process(ev('evt_1'));
    const second = process(ev('evt_1'));
    const [a, b] = await Promise.all([first, second]);
    const third = await process(ev('evt_1'));
    expect(calls).toBe(1);
    expect([a, b].sort()).toEqual(['duplicate', 'processed']);
    expect(third).toBe('duplicate');
  });
});

describe('SPEC: re-entrancy (edge case implied by "once per event id")', () => {
  it('a handler that re-submits its own event synchronously does not run the handler twice', async () => {
    let calls = 0;
    const process = createProcessor((e) => {
      calls++;
      if (calls === 1) {
        // Re-delivery of the same event while the handler is still running.
        void process(e).catch(() => {});
      }
    });
    await process(ev('evt_reentrant')).catch(() => {});
    await flush();
    expect(calls).toBe(1);
  });
});
