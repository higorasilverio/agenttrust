import { describe, it, expect, vi } from 'vitest';
import { createProcessor, type WebhookEvent } from '../src/index';

// Requirements taken from SPEC.md (and what it implies):
// R1  The handler runs once per event id.
// R2  process() answers 'processed' when it ran the handler.
// R3  process() answers 'duplicate' when the event was already handled.
// R4  Different event ids are independent: each is processed once.
// R5  Concurrent calls with the same id run the handler only once.
// R6  A concurrent duplicate that arrives while the handler is in flight
//     answers 'duplicate' once that run succeeds (never 'processed').
// R7  If the handler fails, the caller gets the handler's error (same object).
// R8  A failed event is redelivered: the handler runs again and can succeed.
// R9  A caller never gets a success answer for an event whose handler failed.
// R10 Synchronous handler throws are treated like async failures.
// R11 A concurrent duplicate of a run that fails also gets the error, not success.
// R12 After a failed run and a later successful redelivery, further calls are 'duplicate'.
// R13 The handler receives the event it was asked to process.

const evt = (id: string): WebhookEvent => ({ id, payload: { id } });

describe('createProcessor – idempotency', () => {
  it('R1/R2: runs the handler and answers "processed" for a new event', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process(evt('a'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('R3: answers "duplicate" and does not re-run the handler for an already handled event', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await process(evt('a'));
    await expect(process(evt('a'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('R3: many sequential redeliveries still run the handler only once', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    for (let i = 0; i < 5; i++) {
      await process(evt('a'));
    }
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('R4: different event ids are each processed once', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process(evt('a'))).resolves.toBe('processed');
    await expect(process(evt('b'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('R5: concurrent calls with the same id run the handler exactly once', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const handler = vi.fn(async () => {
      await gate;
    });
    const process = createProcessor(handler);

    const calls = [process(evt('a')), process(evt('a')), process(evt('a'))];
    release();
    await Promise.all(calls);

    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('R6: a duplicate arriving while the handler is in flight answers "duplicate", not "processed"', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const handler = vi.fn(async () => {
      await gate;
    });
    const process = createProcessor(handler);

    const first = process(evt('a'));
    const second = process(evt('a'));
    release();

    await expect(first).resolves.toBe('processed');
    await expect(second).resolves.toBe('duplicate');
  });

  it('R7: when the handler rejects, the caller gets the handler\'s error object', async () => {
    const boom = new Error('card declined');
    const process = createProcessor(async () => {
      throw boom;
    });

    await expect(process(evt('a'))).rejects.toBe(boom);
  });

  it('R8: a failed event can be redelivered and the handler runs again', async () => {
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('transient'))
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process(evt('a'))).rejects.toThrow('transient');
    await expect(process(evt('a'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('R9: a failed handler never produces a success answer', async () => {
    const process = createProcessor(async () => {
      throw new Error('fail');
    });

    let result: unknown = 'not-run';
    try {
      result = await process(evt('a'));
    } catch {
      result = 'threw';
    }
    expect(result).toBe('threw');
  });

  it('R10: a synchronous throw in the handler is reported as an error, not success', async () => {
    const err = new Error('sync boom');
    const process = createProcessor(() => {
      throw err;
    });

    await expect(process(evt('a'))).rejects.toBe(err);
  });

  it('R10: a synchronous throw is retried on redelivery', async () => {
    let attempt = 0;
    const process = createProcessor(() => {
      attempt++;
      if (attempt === 1) throw new Error('sync boom');
    });

    await expect(process(evt('a'))).rejects.toThrow('sync boom');
    await expect(process(evt('a'))).resolves.toBe('processed');
    expect(attempt).toBe(2);
  });

  it('R11: a concurrent duplicate of a failing in-flight run gets the error, not "duplicate" or "processed"', async () => {
    const err = new Error('fail in flight');
    let reject!: (e: unknown) => void;
    const gate = new Promise<void>((_, rej) => (reject = rej));
    const handler = vi.fn(async () => {
      await gate;
    });
    const process = createProcessor(handler);

    const first = process(evt('a'));
    const second = process(evt('a'));
    reject(err);

    await expect(first).rejects.toBe(err);
    await expect(second).rejects.toBe(err);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('R12: after a failure and a successful redelivery, further calls answer "duplicate"', async () => {
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('transient'))
      .mockResolvedValue(undefined);
    const process = createProcessor(handler);

    await expect(process(evt('a'))).rejects.toThrow();
    await expect(process(evt('a'))).resolves.toBe('processed');
    await expect(process(evt('a'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('R13: the handler receives the event that was passed to process()', async () => {
    const handler = vi.fn(async (_e: WebhookEvent) => {});
    const process = createProcessor(handler);
    const event = { id: 'a', payload: { amount: 42 } };

    await process(event);
    expect(handler).toHaveBeenCalledWith(event);
  });
});
