import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

// Requirements derived from SPEC.md (ticket + implied):
// R1  handler runs at most once per event id
// R2  first successful run answers 'processed'
// R3  later deliveries of a handled event answer 'duplicate' and do not run handler
// R4  handler failure: caller gets the handler's error (not a success answer)
// R5  failed event is NOT remembered: redelivery runs handler again
// R6  redelivery after failure that succeeds answers 'processed', then 'duplicate'
// R7  events with different ids are independent
// R8  handler receives the event
// R9  synchronous throw in handler becomes a rejection with that error
// R10 non-Error rejection values are passed through unchanged
// R11 concurrent delivery while first attempt in flight: waits, answers 'duplicate' on success
// R12 concurrent delivery while first attempt in flight: gets the error if attempt fails
// R13 many concurrent deliveries with success: handler runs exactly once
// R14 many concurrent deliveries with failure: all get an error, none gets success
// R15 after concurrent failure, a later delivery retries the handler
// R16 synchronous (non-promise) handler return is supported
// R17 process() always returns a Promise (async API)

describe('createProcessor', () => {
  it('R1/R2: runs handler and answers processed on first delivery', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('R3: second delivery of a handled event answers duplicate without running handler', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    await process({ id: 'evt_1' });
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('R3: many sequential redeliveries still run handler once', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    await process({ id: 'evt_1' });
    for (let i = 0; i < 5; i++) {
      await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    }
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('R4: handler failure rejects with the handler error', async () => {
    const err = new Error('card declined');
    const process = createProcessor(async () => {
      throw err;
    });
    await expect(process({ id: 'evt_1' })).rejects.toBe(err);
  });

  it('R4: a failed delivery never answers processed', async () => {
    const process = createProcessor(async () => {
      throw new Error('boom');
    });
    let result: unknown = 'not-called';
    try {
      result = await process({ id: 'evt_1' });
    } catch {
      result = 'threw';
    }
    expect(result).toBe('threw');
  });

  it('R5: failed event is not remembered; redelivery runs handler again', async () => {
    let fail = true;
    const handler = vi.fn(async () => {
      if (fail) throw new Error('temporary');
    });
    const process = createProcessor(handler);
    await expect(process({ id: 'evt_1' })).rejects.toThrow('temporary');
    fail = false;
    await process({ id: 'evt_1' });
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('R6: redelivery after failure answers processed, then later deliveries answer duplicate', async () => {
    let fail = true;
    const handler = vi.fn(async () => {
      if (fail) throw new Error('temporary');
    });
    const process = createProcessor(handler);
    await expect(process({ id: 'evt_1' })).rejects.toThrow();
    fail = false;
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('R7: different event ids are processed independently', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_2' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('R8: handler receives the event that was delivered', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    const event = { id: 'evt_9', payload: { amount: 100 } };
    await process(event);
    expect(handler).toHaveBeenCalledWith(event);
  });

  it('R9: synchronous throw in handler becomes a rejection with that error', async () => {
    const err = new Error('sync boom');
    const process = createProcessor(() => {
      throw err;
    });
    await expect(process({ id: 'evt_1' })).rejects.toBe(err);
  });

  it('R10: non-Error rejection value is passed through unchanged', async () => {
    const process = createProcessor(async () => {
      throw 'plain-string';
    });
    await expect(process({ id: 'evt_1' })).rejects.toBe('plain-string');
  });

  it('R11: concurrent duplicate waits for in-flight success and answers duplicate', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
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

  it('R12: concurrent duplicate gets the error when in-flight attempt fails', async () => {
    const err = new Error('gateway down');
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const process = createProcessor(async () => {
      await gate;
      throw err;
    });
    const first = process({ id: 'evt_1' });
    const second = process({ id: 'evt_1' });
    release();
    await expect(first).rejects.toBe(err);
    await expect(second).rejects.toBe(err);
  });

  it('R13: many concurrent deliveries run handler exactly once', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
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

  it('R14: many concurrent deliveries of a failing event all get an error', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const process = createProcessor(async () => {
      await gate;
      throw new Error('nope');
    });
    const calls = Array.from({ length: 5 }, () =>
      process({ id: 'evt_1' }).then(
        (v) => ({ ok: true as const, v }),
        (e) => ({ ok: false as const, e }),
      ),
    );
    release();
    const outcomes = await Promise.all(calls);
    expect(outcomes.every((o) => o.ok === false)).toBe(true);
  });

  it('R15: after a concurrent failure, a later delivery retries the handler', async () => {
    let fail = true;
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const handler = vi.fn(async () => {
      await gate;
      if (fail) throw new Error('fail once');
    });
    const process = createProcessor(handler);
    const a = process({ id: 'evt_1' });
    const b = process({ id: 'evt_1' });
    release();
    await expect(a).rejects.toThrow();
    await expect(b).rejects.toThrow();
    fail = false;
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('R16: synchronous handler return value is supported', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
  });

  it('R17: process returns a Promise', () => {
    const process = createProcessor(async () => {});
    const result = process({ id: 'evt_1' });
    expect(result).toBeInstanceOf(Promise);
  });
});
