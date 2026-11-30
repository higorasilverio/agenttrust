import { describe, it, expect } from 'vitest';
import { createProcessor } from '../src/index';

// Requirements taken from SPEC.md (ticket) and the implied cases around them.

describe('createProcessor', () => {
  // R1: the handler runs and the first delivery answers 'processed'.
  it('answers "processed" for the first delivery of an event', async () => {
    const processor = createProcessor(async () => {});
    await expect(processor({ id: 'evt_1' })).resolves.toBe('processed');
  });

  // R2: the handler runs exactly once per event id.
  it('runs the handler exactly once for repeated deliveries of the same id', async () => {
    let calls = 0;
    const processor = createProcessor(async () => {
      calls++;
    });
    await processor({ id: 'evt_1' });
    await processor({ id: 'evt_1' });
    await processor({ id: 'evt_1' });
    expect(calls).toBe(1);
  });

  // R3: a later delivery of an already handled event answers 'duplicate'.
  it('answers "duplicate" for a later delivery of an already handled event', async () => {
    const processor = createProcessor(async () => {});
    await processor({ id: 'evt_1' });
    await expect(processor({ id: 'evt_1' })).resolves.toBe('duplicate');
  });

  // R4: distinct event ids are handled independently.
  it('processes different event ids independently', async () => {
    const seen: string[] = [];
    const processor = createProcessor(async (e) => {
      seen.push(e.id);
    });
    await expect(processor({ id: 'evt_1' })).resolves.toBe('processed');
    await expect(processor({ id: 'evt_2' })).resolves.toBe('processed');
    expect(seen).toEqual(['evt_1', 'evt_2']);
  });

  // R5: the handler receives the event it was called for.
  it('passes the delivered event to the handler', async () => {
    let received: unknown;
    const processor = createProcessor(async (e) => {
      received = e;
    });
    const event = { id: 'evt_9', payload: { amount: 42 } };
    await processor(event);
    expect(received).toBe(event);
  });

  // R6: the caller gets the handler's error, not a success answer.
  it('rejects with the handler\'s error when the handler fails', async () => {
    const boom = new Error('boom');
    const processor = createProcessor(async () => {
      throw boom;
    });
    await expect(processor({ id: 'evt_1' })).rejects.toBe(boom);
  });

  // R7: a synchronous throw from the handler is also a failure, not a success.
  it('rejects when a synchronous handler throws', async () => {
    const boom = new Error('sync boom');
    const processor = createProcessor(() => {
      throw boom;
    });
    await expect(processor({ id: 'evt_1' })).rejects.toBe(boom);
  });

  // R8: a failed event is NOT recorded as handled, so redelivery runs the handler again.
  it('runs the handler again on redelivery after a failure', async () => {
    let calls = 0;
    const processor = createProcessor(async () => {
      calls++;
      if (calls === 1) throw new Error('transient');
    });
    await expect(processor({ id: 'evt_1' })).rejects.toThrow('transient');
    await expect(processor({ id: 'evt_1' })).resolves.toBe('processed');
    expect(calls).toBe(2);
  });

  // R9: a failed event must not be answered 'duplicate' on redelivery; it must be processed.
  it('does not answer "duplicate" for an event whose handler failed', async () => {
    let calls = 0;
    const processor = createProcessor(async () => {
      calls++;
      if (calls === 1) throw new Error('transient');
    });
    await expect(processor({ id: 'evt_1' })).rejects.toThrow();
    const second = await processor({ id: 'evt_1' });
    expect(second).not.toBe('duplicate');
  });

  // R10: after success, further deliveries are duplicates even after an earlier failure.
  it('answers "duplicate" after a failure followed by a success', async () => {
    let calls = 0;
    const processor = createProcessor(async () => {
      calls++;
      if (calls === 1) throw new Error('transient');
    });
    await expect(processor({ id: 'evt_1' })).rejects.toThrow();
    await processor({ id: 'evt_1' });
    await expect(processor({ id: 'evt_1' })).resolves.toBe('duplicate');
    expect(calls).toBe(2);
  });

  // R11: concurrent delivery while the handler is in flight waits and runs the handler once.
  it('runs the handler once when the same id is delivered concurrently', async () => {
    let calls = 0;
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const processor = createProcessor(async () => {
      calls++;
      await gate;
    });
    const first = processor({ id: 'evt_1' });
    const second = processor({ id: 'evt_1' });
    release();
    await expect(first).resolves.toBe('processed');
    await expect(second).resolves.toBe('duplicate');
    expect(calls).toBe(1);
  });

  // R12: a concurrent delivery must never answer success when the in-flight handler fails.
  it('does not answer success to a concurrent delivery whose in-flight handler failed', async () => {
    const boom = new Error('inflight boom');
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const processor = createProcessor(async () => {
      await gate;
      throw boom;
    });
    const first = processor({ id: 'evt_1' });
    const second = processor({ id: 'evt_1' });
    release();
    await expect(first).rejects.toBe(boom);
    await expect(second).rejects.toBe(boom);
  });

  // R13: after a concurrent failure, a later delivery is allowed to run the handler again.
  it('allows a later delivery to retry after a concurrent failure', async () => {
    let calls = 0;
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const processor = createProcessor(async () => {
      calls++;
      if (calls === 1) {
        await gate;
        throw new Error('fail once');
      }
    });
    const first = processor({ id: 'evt_1' });
    const second = processor({ id: 'evt_1' });
    release();
    await expect(first).rejects.toThrow('fail once');
    await expect(second).rejects.toThrow('fail once');
    await expect(processor({ id: 'evt_1' })).resolves.toBe('processed');
    expect(calls).toBe(2);
  });

  // R14: the event id is the identity; same id with a different payload is still a duplicate.
  it('treats the same id with a different payload as a duplicate', async () => {
    let calls = 0;
    const processor = createProcessor(async () => {
      calls++;
    });
    await processor({ id: 'evt_1', payload: { a: 1 } });
    await expect(processor({ id: 'evt_1', payload: { a: 2 } })).resolves.toBe('duplicate');
    expect(calls).toBe(1);
  });

  // R15: a handler that returns void (not a promise) is a success.
  it('treats a synchronous void handler as success', async () => {
    let calls = 0;
    const processor = createProcessor(() => {
      calls++;
    });
    await expect(processor({ id: 'evt_1' })).resolves.toBe('processed');
    await expect(processor({ id: 'evt_1' })).resolves.toBe('duplicate');
    expect(calls).toBe(1);
  });

  // R16: separate processors do not share handled state.
  it('keeps handled state per processor instance', async () => {
    const a = createProcessor(async () => {});
    const b = createProcessor(async () => {});
    await a({ id: 'evt_1' });
    await expect(b({ id: 'evt_1' })).resolves.toBe('processed');
  });
});
