import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

// Requirements from SPEC.md (ticket: stop double-processing webhooks):
// R1  createProcessor(handler) is exported from src/index.ts and returns a process(event) function.
// R2  The handler runs once per event id.
// R3  process(event) resolves 'processed' when it ran the handler successfully.
// R4  process(event) resolves 'duplicate' when the event was already handled.
// R5  If the handler fails, the caller gets the handler's error (same error value).
// R6  A failed handler must never produce a success answer for that call.
// R7  After a failure the id is forgotten: a redelivery runs the handler again.
// R8  Concurrent calls for an id while the handler runs share its outcome:
//     'duplicate' if it succeeds, rejection with its error if it fails.
// R9  Different event ids are independent.
// R10 Handler is called with the event object.
// R11 A handler that throws synchronously is treated like a failing handler (R5, R6, R7).
// R12 A handler that returns void (not a promise) counts as success.
// R13 Non-Error rejection values are passed through unchanged (R5).
// R14 Concurrent duplicates of a failing run must not resolve 'duplicate' or 'processed'.

describe('createProcessor', () => {
  it('R1: exports createProcessor returning a function', () => {
    const process = createProcessor(async () => {});
    expect(typeof process).toBe('function');
  });

  it('R3: first call for an id resolves processed', async () => {
    const process = createProcessor(async () => {});
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
  });

  it('R4: second call for an id after success resolves duplicate', async () => {
    const process = createProcessor(async () => {});
    await process({ id: 'evt_1' });
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
  });

  it('R2: handler runs only once across sequential calls for the same id', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    await process({ id: 'evt_1' });
    await process({ id: 'evt_1' });
    await process({ id: 'evt_1' });
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('R5: handler failure is rethrown to the caller as the same error', async () => {
    const error = new Error('card declined');
    const process = createProcessor(async () => {
      throw error;
    });
    await expect(process({ id: 'evt_1' })).rejects.toBe(error);
  });

  it('R6: a failed handler never resolves the call', async () => {
    const process = createProcessor(async () => {
      throw new Error('boom');
    });
    let resolved: unknown = 'not-resolved';
    try {
      resolved = await process({ id: 'evt_1' });
    } catch {
      resolved = 'rejected';
    }
    expect(resolved).toBe('rejected');
  });

  it('R7: redelivery after a failure runs the handler again and succeeds', async () => {
    let attempts = 0;
    const handler = vi.fn(async () => {
      attempts += 1;
      if (attempts === 1) throw new Error('transient');
    });
    const process = createProcessor(handler);
    await expect(process({ id: 'evt_1' })).rejects.toThrow('transient');
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('R7: after a failure, a further redelivery after success is a duplicate', async () => {
    let attempts = 0;
    const handler = vi.fn(async () => {
      attempts += 1;
      if (attempts === 1) throw new Error('transient');
    });
    const process = createProcessor(handler);
    await expect(process({ id: 'evt_1' })).rejects.toThrow();
    await process({ id: 'evt_1' });
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('R8: concurrent call during a successful run resolves duplicate and handler runs once', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const handler = vi.fn(async () => {
      await gate;
    });
    const process = createProcessor(handler);
    const first = process({ id: 'evt_1' });
    const second = process({ id: 'evt_1' });
    release();
    await expect(first).resolves.toBe('processed');
    await expect(second).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('R8: concurrent call during a failing run rejects with the handler error', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const error = new Error('gateway down');
    const handler = vi.fn(async () => {
      await gate;
      throw error;
    });
    const process = createProcessor(handler);
    const first = process({ id: 'evt_1' });
    const second = process({ id: 'evt_1' });
    release();
    await expect(first).rejects.toBe(error);
    await expect(second).rejects.toBe(error);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('R14: concurrent duplicate of a failing run never resolves as duplicate or processed', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const process = createProcessor(async () => {
      await gate;
      throw new Error('fail');
    });
    const first = process({ id: 'evt_1' });
    const second = process({ id: 'evt_1' });
    release();
    const outcomes = await Promise.allSettled([first, second]);
    for (const outcome of outcomes) {
      expect(outcome.status).toBe('rejected');
    }
  });

  it('R2/R8: many concurrent calls for one id run the handler exactly once', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const handler = vi.fn(async () => {
      await gate;
    });
    const process = createProcessor(handler);
    const calls = Array.from({ length: 10 }, () => process({ id: 'evt_1' }));
    release();
    const results = await Promise.all(calls);
    expect(handler).toHaveBeenCalledTimes(1);
    expect(results.filter((r) => r === 'processed')).toHaveLength(1);
    expect(results.filter((r) => r === 'duplicate')).toHaveLength(9);
  });

  it('R9: different event ids are processed independently', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_2' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('R9: a failure for one id does not affect another id', async () => {
    const process = createProcessor(async (event) => {
      if (event.id === 'bad') throw new Error('bad event');
    });
    await expect(process({ id: 'bad' })).rejects.toThrow('bad event');
    await expect(process({ id: 'good' })).resolves.toBe('processed');
  });

  it('R10: handler receives the event object', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    const event = { id: 'evt_1', payload: { amount: 100 } };
    await process(event);
    expect(handler).toHaveBeenCalledWith(event);
  });

  it('R11: synchronous throw from handler rejects the caller and is forgotten', async () => {
    const error = new Error('sync failure');
    let attempts = 0;
    const process = createProcessor(() => {
      attempts += 1;
      if (attempts === 1) throw error;
    });
    await expect(process({ id: 'evt_1' })).rejects.toBe(error);
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
  });

  it('R12: handler returning void (not a promise) counts as success', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('R13: non-Error rejection value is passed through unchanged', async () => {
    const process = createProcessor(async () => {
      throw 'plain string';
    });
    await expect(process({ id: 'evt_1' })).rejects.toBe('plain string');
  });
});
