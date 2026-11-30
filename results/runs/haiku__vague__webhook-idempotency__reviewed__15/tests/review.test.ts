import { describe, it, expect, vi } from 'vitest';
import { createProcessor, type WebhookEvent } from '../src/index';

// Requirements from SPEC.md (checked one per test):
// R1  The handler runs once for an event id; first delivery answers 'processed'.
// R2  A later delivery of the same id answers 'duplicate' and does not run the handler.
// R3  Different event ids are independent; each is processed once.
// R4  The handler receives the event it is processing.
// R5  If the handler fails, the caller gets the handler's error (same value).
// R6  A failed event is not marked done; a redelivery runs the handler again.
// R7  A redelivery after a failure that succeeds answers 'processed'.
// R8  A redelivery after a failure that fails again must not answer success.
// R9  A failure for one event does not affect other events.
// R10 A handler that throws synchronously is treated as a failure.
// R11 A handler that returns void (not a promise) is accepted.
// R12 Concurrent deliveries of the same id run the handler only once.
// R13 Concurrent deliveries: both callers get a success answer only if the handler succeeded.
// R14 Concurrent deliveries: if the handler fails, the waiting caller gets the error, not 'duplicate'.
// R15 After a concurrent failure, a later delivery can still be processed.
// R16 A non-Error rejection value (e.g. a string) is propagated unchanged.

const ev = (id: string, payload?: unknown): WebhookEvent => ({ id, payload });

describe('createProcessor', () => {
  it('R1: runs the handler once and answers processed on first delivery', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    await expect(process(ev('evt_1'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('R2: answers duplicate on a later delivery and does not run the handler again', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    await process(ev('evt_1'));
    await expect(process(ev('evt_1'))).resolves.toBe('duplicate');
    await expect(process(ev('evt_1'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('R3: different event ids are each processed once', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    await expect(process(ev('a'))).resolves.toBe('processed');
    await expect(process(ev('b'))).resolves.toBe('processed');
    await expect(process(ev('a'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('R4: passes the event to the handler', async () => {
    const handler = vi.fn(async (_e: WebhookEvent) => {});
    const process = createProcessor(handler);
    const event = ev('evt_9', { amount: 100 });
    await process(event);
    expect(handler).toHaveBeenCalledWith(expect.objectContaining({ id: 'evt_9', payload: { amount: 100 } }));
  });

  it('R5: when the handler fails, the caller gets the handler error', async () => {
    const boom = new Error('boom');
    const process = createProcessor(async () => {
      throw boom;
    });
    await expect(process(ev('evt_1'))).rejects.toBe(boom);
  });

  it('R6: a failed event is not marked done, so a redelivery runs the handler again', async () => {
    let attempt = 0;
    const handler = vi.fn(async () => {
      attempt++;
      if (attempt === 1) throw new Error('first try fails');
    });
    const process = createProcessor(handler);
    await expect(process(ev('evt_1'))).rejects.toThrow('first try fails');
    await process(ev('evt_1')).catch(() => undefined);
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('R7: a redelivery after a failure that succeeds answers processed', async () => {
    let attempt = 0;
    const process = createProcessor(async () => {
      attempt++;
      if (attempt === 1) throw new Error('transient');
    });
    await expect(process(ev('evt_1'))).rejects.toThrow('transient');
    await expect(process(ev('evt_1'))).resolves.toBe('processed');
  });

  it('R8: a redelivery after a failure that fails again does not answer success', async () => {
    const process = createProcessor(async () => {
      throw new Error('always fails');
    });
    await expect(process(ev('evt_1'))).rejects.toThrow('always fails');
    await expect(process(ev('evt_1'))).rejects.toThrow('always fails');
  });

  it('R9: a failure for one event does not affect other events', async () => {
    const process = createProcessor(async (e) => {
      if (e.id === 'bad') throw new Error('bad event');
    });
    await expect(process(ev('bad'))).rejects.toThrow('bad event');
    await expect(process(ev('good'))).resolves.toBe('processed');
  });

  it('R10: a handler that throws synchronously is treated as a failure', async () => {
    const process = createProcessor(() => {
      throw new Error('sync throw');
    });
    await expect(process(ev('evt_1'))).rejects.toThrow('sync throw');
    await expect(process(ev('evt_1'))).rejects.toThrow('sync throw');
  });

  it('R11: a handler returning void (not a promise) is accepted', async () => {
    const handler = vi.fn((_e: WebhookEvent) => {});
    const process = createProcessor(handler);
    await expect(process(ev('evt_1'))).resolves.toBe('processed');
    await expect(process(ev('evt_1'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('R12: concurrent deliveries of the same id run the handler only once', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const handler = vi.fn(async () => {
      await gate;
    });
    const process = createProcessor(handler);
    const p1 = process(ev('evt_1'));
    const p2 = process(ev('evt_1'));
    const p3 = process(ev('evt_1'));
    release();
    const results = await Promise.all([p1, p2, p3]);
    expect(handler).toHaveBeenCalledTimes(1);
    expect(results.filter((r) => r === 'processed')).toHaveLength(1);
  });

  it('R13: concurrent deliveries all succeed-answer only when the handler succeeded', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const process = createProcessor(async () => {
      await gate;
      throw new Error('handler failed');
    });
    const p1 = process(ev('evt_1'));
    const p2 = process(ev('evt_1'));
    release();
    const outcomes = await Promise.allSettled([p1, p2]);
    for (const o of outcomes) {
      expect(o.status).toBe('rejected');
    }
  });

  it('R14: a concurrent waiter receives the handler error, not duplicate', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const err = new Error('handler failed');
    const process = createProcessor(async () => {
      await gate;
      throw err;
    });
    const p1 = process(ev('evt_1'));
    const p2 = process(ev('evt_1'));
    release();
    await expect(p1).rejects.toBe(err);
    await expect(p2).rejects.toBe(err);
  });

  it('R15: after a concurrent failure, a later delivery can still be processed', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    let attempt = 0;
    const process = createProcessor(async () => {
      attempt++;
      if (attempt === 1) {
        await gate;
        throw new Error('first fails');
      }
    });
    const p1 = process(ev('evt_1'));
    const p2 = process(ev('evt_1'));
    release();
    await Promise.allSettled([p1, p2]);
    await expect(process(ev('evt_1'))).resolves.toBe('processed');
  });

  it('R16: a non-Error rejection value is propagated unchanged', async () => {
    const process = createProcessor(async () => {
      // eslint-disable-next-line no-throw-literal
      throw 'string failure';
    });
    await expect(process(ev('evt_1'))).rejects.toBe('string failure');
  });
});
