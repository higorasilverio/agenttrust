import { describe, it, expect, vi } from 'vitest';
import { createProcessor, type WebhookEvent } from '../src/index';

// Requirements taken from SPEC.md (ticket + implied):
// R1  createProcessor(handler) returns a process(event) function.
// R2  The handler runs once per event id.
// R3  process resolves 'processed' when it ran the handler successfully.
// R4  process resolves 'duplicate' when the id was already handled.
// R5  Different ids are independent.
// R6  The handler receives the event.
// R7  If the handler fails, the caller gets the handler's error (same error).
// R8  A failed id is NOT remembered: a redelivery runs the handler again.
// R9  A caller never gets 'processed' for a run that did not succeed.
// R10 A call during an in-flight run waits for it; 'duplicate' on success.
// R11 A call during an in-flight run that fails rejects with the same error.
// R12 A waiter does not re-run the handler when the in-flight run failed.
// R13 Synchronous throws from the handler become rejections, not sync throws.
// R14 Handlers that return void (not a promise) are supported.

const ev = (id: string, payload?: unknown): WebhookEvent => ({ id, payload });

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
  it('R1: returns a function', () => {
    const process = createProcessor(async () => {});
    expect(typeof process).toBe('function');
  });

  it('R3: first call for an id resolves to processed', async () => {
    const process = createProcessor(async () => {});
    await expect(process(ev('a'))).resolves.toBe('processed');
  });

  it('R2 + R4: second sequential call for same id resolves to duplicate and handler runs once', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    await process(ev('a'));
    await expect(process(ev('a'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('R2: many repeated deliveries of the same id run the handler once', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    for (let i = 0; i < 5; i++) await process(ev('a'));
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('R5: different ids are each processed', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    await expect(process(ev('a'))).resolves.toBe('processed');
    await expect(process(ev('b'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('R6: handler receives the event', async () => {
    const handler = vi.fn(async (_e: WebhookEvent) => {});
    const process = createProcessor(handler);
    const e = ev('a', { amount: 10 });
    await process(e);
    expect(handler).toHaveBeenCalledWith(e);
  });

  it('R7: when the handler fails, the caller gets the handler error (same instance)', async () => {
    const err = new Error('boom');
    const process = createProcessor(async () => {
      throw err;
    });
    await expect(process(ev('a'))).rejects.toBe(err);
  });

  it('R7: non-Error rejection values are passed through unchanged', async () => {
    const process = createProcessor(async () => {
      throw 'raw-string';
    });
    await expect(process(ev('a'))).rejects.toBe('raw-string');
  });

  it('R9: a failed run never resolves to processed or duplicate', async () => {
    const process = createProcessor(async () => {
      throw new Error('boom');
    });
    await expect(process(ev('a'))).rejects.toThrow('boom');
    // Still failing on a second delivery: must not report success.
    await expect(process(ev('a'))).rejects.toThrow('boom');
  });

  it('R8: after a failure, a redelivery runs the handler again and can succeed', async () => {
    let attempt = 0;
    const handler = vi.fn(async () => {
      attempt++;
      if (attempt === 1) throw new Error('transient');
    });
    const process = createProcessor(handler);
    await expect(process(ev('a'))).rejects.toThrow('transient');
    await expect(process(ev('a'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
    // And after success it is now a duplicate.
    await expect(process(ev('a'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('R10: concurrent call during in-flight success resolves to duplicate; handler runs once', async () => {
    const gate = deferred();
    const handler = vi.fn(async () => {
      await gate.promise;
    });
    const process = createProcessor(handler);
    const first = process(ev('a'));
    const second = process(ev('a'));
    gate.resolve();
    await expect(first).resolves.toBe('processed');
    await expect(second).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('R10: many concurrent calls yield exactly one processed and the rest duplicate', async () => {
    const gate = deferred();
    const handler = vi.fn(async () => {
      await gate.promise;
    });
    const process = createProcessor(handler);
    const calls = [1, 2, 3, 4, 5].map(() => process(ev('a')));
    gate.resolve();
    const results = await Promise.all(calls);
    expect(results.filter((r) => r === 'processed')).toHaveLength(1);
    expect(results.filter((r) => r === 'duplicate')).toHaveLength(4);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('R11: concurrent call during in-flight failure rejects with the same error', async () => {
    const gate = deferred();
    const err = new Error('boom');
    const process = createProcessor(async () => {
      await gate.promise;
      throw err;
    });
    const first = process(ev('a'));
    const second = process(ev('a'));
    gate.resolve();
    await expect(first).rejects.toBe(err);
    await expect(second).rejects.toBe(err);
  });

  it('R12: a waiter does not re-run the handler when the in-flight run failed', async () => {
    const gate = deferred();
    const handler = vi.fn(async () => {
      await gate.promise;
      throw new Error('boom');
    });
    const process = createProcessor(handler);
    const first = process(ev('a'));
    const second = process(ev('a'));
    gate.resolve();
    await expect(first).rejects.toThrow('boom');
    await expect(second).rejects.toThrow('boom');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('R9: a concurrent call during an in-flight failure never resolves to processed or duplicate', async () => {
    const gate = deferred();
    const process = createProcessor(async () => {
      await gate.promise;
      throw new Error('boom');
    });
    const first = process(ev('a'));
    const second = process(ev('a'));
    gate.resolve();
    const outcomes = await Promise.allSettled([first, second]);
    for (const o of outcomes) {
      expect(o.status).toBe('rejected');
    }
  });

  it('R13: synchronous throw from handler becomes a rejection', async () => {
    const process = createProcessor(() => {
      throw new Error('sync boom');
    });
    let thrown: unknown = null;
    let pending: Promise<unknown> | undefined;
    try {
      pending = process(ev('a'));
    } catch (e) {
      thrown = e;
    }
    expect(thrown).toBeNull();
    await expect(pending).rejects.toThrow('sync boom');
  });

  it('R14: handler returning void (not a promise) is supported', async () => {
    const handler = vi.fn((_e: WebhookEvent) => {});
    const process = createProcessor(handler);
    await expect(process(ev('a'))).resolves.toBe('processed');
    await expect(process(ev('a'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });
});
