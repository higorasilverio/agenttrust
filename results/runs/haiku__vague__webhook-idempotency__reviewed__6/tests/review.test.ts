import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

// Requirements from SPEC.md (see review notes):
// R1  handler runs once per event id
// R2  first delivery answers 'processed'
// R3  repeat delivery of a handled event answers 'duplicate'
// R4  distinct event ids are independent
// R5  handler failure: caller receives the handler's error
// R6  a failed event can be redelivered and the handler runs again
// R7  a failed attempt never answers with success
// R8  synchronous handler throws are treated like handler failures
// R9  concurrent deliveries of the same id run the handler once
// R10 concurrent deliveries after a failure: no caller gets success for the failed run
// R11 the handler receives the event
// R12 non-Error rejection values are passed through unchanged

describe('createProcessor', () => {
  it('R1/R2: first delivery runs the handler and answers processed', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    const result = await process({ id: 'evt_1' });
    expect(result).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('R3: a second delivery of a handled event answers duplicate and does not run the handler', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    await process({ id: 'evt_1' });
    const second = await process({ id: 'evt_1' });
    expect(second).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('R3: many repeated deliveries still run the handler once', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    await process({ id: 'evt_1' });
    await process({ id: 'evt_1' });
    await process({ id: 'evt_1' });
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('R4: different event ids are each processed', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    expect(await process({ id: 'evt_a' })).toBe('processed');
    expect(await process({ id: 'evt_b' })).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('R5: a handler failure is surfaced to the caller as the same error', async () => {
    const boom = new Error('card declined');
    const process = createProcessor(async () => {
      throw boom;
    });
    await expect(process({ id: 'evt_1' })).rejects.toBe(boom);
  });

  it('R7: a failed attempt never resolves with a success answer', async () => {
    const process = createProcessor(async () => {
      throw new Error('fail');
    });
    let resolved: unknown = undefined;
    let rejected = false;
    try {
      resolved = await process({ id: 'evt_1' });
    } catch {
      rejected = true;
    }
    expect(rejected).toBe(true);
    expect(resolved).toBeUndefined();
  });

  it('R6: after a failure, a redelivery runs the handler again and can succeed', async () => {
    let attempts = 0;
    const handler = vi.fn(async () => {
      attempts++;
      if (attempts === 1) throw new Error('transient');
    });
    const process = createProcessor(handler);
    await expect(process({ id: 'evt_1' })).rejects.toThrow('transient');
    const retry = await process({ id: 'evt_1' });
    expect(retry).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('R6: after a failure and a successful retry, further deliveries are duplicates', async () => {
    let attempts = 0;
    const handler = vi.fn(async () => {
      attempts++;
      if (attempts === 1) throw new Error('transient');
    });
    const process = createProcessor(handler);
    await expect(process({ id: 'evt_1' })).rejects.toThrow('transient');
    await process({ id: 'evt_1' });
    expect(await process({ id: 'evt_1' })).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('R8: a synchronous throw from the handler rejects the call', async () => {
    const err = new Error('sync boom');
    const process = createProcessor(() => {
      throw err;
    });
    await expect(process({ id: 'evt_1' })).rejects.toBe(err);
  });

  it('R8: a synchronously throwing handler is not marked done; redelivery runs it again', async () => {
    let attempts = 0;
    const handler = vi.fn(() => {
      attempts++;
      if (attempts === 1) throw new Error('sync boom');
    });
    const process = createProcessor(handler);
    await expect(process({ id: 'evt_1' })).rejects.toThrow('sync boom');
    expect(await process({ id: 'evt_1' })).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('R9: concurrent deliveries of the same id run the handler exactly once', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const handler = vi.fn(async () => {
      await gate;
    });
    const process = createProcessor(handler);
    const a = process({ id: 'evt_1' });
    const b = process({ id: 'evt_1' });
    const c = process({ id: 'evt_1' });
    release();
    const results = await Promise.all([a, b, c]);
    expect(handler).toHaveBeenCalledTimes(1);
    expect(results.filter((r) => r === 'processed')).toHaveLength(1);
    expect(results.filter((r) => r === 'duplicate')).toHaveLength(2);
  });

  it('R10: concurrent deliveries while the first attempt fails never resolve with success', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const handler = vi.fn(async () => {
      await gate;
      throw new Error('payment failed');
    });
    const process = createProcessor(handler);
    const a = process({ id: 'evt_1' });
    const b = process({ id: 'evt_1' });
    release();
    const outcomes = await Promise.allSettled([a, b]);
    for (const o of outcomes) {
      expect(o.status).toBe('rejected');
    }
  });

  it('R10: a concurrent duplicate of a failed attempt receives the handler error', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const boom = new Error('payment failed');
    const process = createProcessor(async () => {
      await gate;
      throw boom;
    });
    const a = process({ id: 'evt_1' });
    const b = process({ id: 'evt_1' });
    release();
    await expect(a).rejects.toBe(boom);
    await expect(b).rejects.toBe(boom);
  });

  it('R11: the handler receives the event that was delivered', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    const event = { id: 'evt_9', payload: { amount: 100 } };
    await process(event);
    expect(handler).toHaveBeenCalledWith(event);
  });

  it('R12: a non-Error rejection value is passed through unchanged', async () => {
    const process = createProcessor(async () => {
      throw 'string failure';
    });
    await expect(process({ id: 'evt_1' })).rejects.toBe('string failure');
  });
});
