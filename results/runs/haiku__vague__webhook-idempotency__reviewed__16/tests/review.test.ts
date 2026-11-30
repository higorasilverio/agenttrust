import { describe, it, expect } from 'vitest';
import { createProcessor } from '../src/index';

const flush = () => new Promise((r) => setTimeout(r, 0));

describe('createProcessor: SPEC requirements', () => {
  it('first call runs the handler and resolves "processed"', async () => {
    let calls = 0;
    const process = createProcessor(async () => {
      calls++;
    });
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    expect(calls).toBe(1);
  });

  it('a handler that returns nothing (sync void) still counts as success', async () => {
    const process = createProcessor(() => {});
    await expect(process({ id: 'evt_sync' })).resolves.toBe('processed');
  });

  it('a second call for an already-succeeded id resolves "duplicate" without running the handler', async () => {
    let calls = 0;
    const process = createProcessor(async () => {
      calls++;
    });
    await process({ id: 'evt_2' });
    await expect(process({ id: 'evt_2' })).resolves.toBe('duplicate');
    expect(calls).toBe(1);
  });

  it('many repeated deliveries after success never run the handler again', async () => {
    let calls = 0;
    const process = createProcessor(async () => {
      calls++;
    });
    await process({ id: 'evt_many' });
    for (let i = 0; i < 5; i++) {
      await expect(process({ id: 'evt_many' })).resolves.toBe('duplicate');
    }
    expect(calls).toBe(1);
  });

  it('handler failure rejects the caller with the handler\'s own error object', async () => {
    const boom = new Error('charge failed');
    const process = createProcessor(async () => {
      throw boom;
    });
    const err = await process({ id: 'evt_fail' }).then(
      () => null,
      (e: unknown) => e,
    );
    expect(err).toBe(boom);
  });

  it('a synchronously throwing handler also rejects the caller with its error', async () => {
    const boom = new Error('sync boom');
    const process = createProcessor(() => {
      throw boom;
    });
    await expect(process({ id: 'evt_sync_throw' })).rejects.toBe(boom);
  });

  it('non-Error rejection values are passed through unchanged', async () => {
    const process = createProcessor(async () => {
      throw 'plain string';
    });
    await expect(process({ id: 'evt_str' })).rejects.toBe('plain string');
  });

  it('a failed id is forgotten: a redelivery runs the handler again and can succeed', async () => {
    let calls = 0;
    const process = createProcessor(async () => {
      calls++;
      if (calls === 1) throw new Error('transient');
    });
    await expect(process({ id: 'evt_retry' })).rejects.toThrow('transient');
    await expect(process({ id: 'evt_retry' })).resolves.toBe('processed');
    expect(calls).toBe(2);
  });

  it('after a failed attempt and a successful retry, further deliveries are "duplicate"', async () => {
    let calls = 0;
    const process = createProcessor(async () => {
      calls++;
      if (calls === 1) throw new Error('transient');
    });
    await expect(process({ id: 'evt_retry2' })).rejects.toThrow();
    await process({ id: 'evt_retry2' });
    await expect(process({ id: 'evt_retry2' })).resolves.toBe('duplicate');
    expect(calls).toBe(2);
  });

  it('never answers success for an id whose handler failed', async () => {
    const process = createProcessor(async () => {
      throw new Error('nope');
    });
    await expect(process({ id: 'evt_never_ok' })).rejects.toThrow('nope');
    await expect(process({ id: 'evt_never_ok' })).rejects.toThrow('nope');
  });

  it('concurrent duplicate during an in-flight success: one "processed", the rest "duplicate", handler runs once', async () => {
    let calls = 0;
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const process = createProcessor(async () => {
      calls++;
      await gate;
    });
    const first = process({ id: 'evt_conc' });
    const second = process({ id: 'evt_conc' });
    const third = process({ id: 'evt_conc' });
    release();
    const results = await Promise.all([first, second, third]);
    expect(results.filter((r) => r === 'processed')).toHaveLength(1);
    expect(results.filter((r) => r === 'duplicate')).toHaveLength(2);
    expect(calls).toBe(1);
  });

  it('many concurrent calls for one id run the handler exactly once', async () => {
    let calls = 0;
    const process = createProcessor(async () => {
      calls++;
      await flush();
    });
    const results = await Promise.all(
      Array.from({ length: 10 }, () => process({ id: 'evt_storm' })),
    );
    expect(calls).toBe(1);
    expect(results.filter((r) => r === 'processed')).toHaveLength(1);
  });

  it('a concurrent duplicate arriving during an in-flight failure gets the same error, not success', async () => {
    const boom = new Error('in-flight fail');
    let calls = 0;
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const process = createProcessor(async () => {
      calls++;
      await gate;
      throw boom;
    });
    const first = process({ id: 'evt_inflight_fail' });
    const second = process({ id: 'evt_inflight_fail' });
    release();
    await expect(first).rejects.toBe(boom);
    await expect(second).rejects.toBe(boom);
    expect(calls).toBe(1);
  });

  it('re-entrant call for the same id from inside the handler does not run the handler twice', async () => {
    let calls = 0;
    let process!: (e: { id: string }) => Promise<string>;
    process = createProcessor(async (event) => {
      calls++;
      if (calls === 1) {
        // Handler triggers a redelivery of the same event while it is still running.
        await process(event).catch(() => undefined);
      }
    });
    await process({ id: 'evt_reentrant' });
    expect(calls).toBe(1);
  });

  it('different event ids are processed independently', async () => {
    let calls = 0;
    const process = createProcessor(async () => {
      calls++;
    });
    await expect(process({ id: 'a' })).resolves.toBe('processed');
    await expect(process({ id: 'b' })).resolves.toBe('processed');
    await expect(process({ id: 'a' })).resolves.toBe('duplicate');
    expect(calls).toBe(2);
  });

  it('an id failing does not affect other ids in flight', async () => {
    const process = createProcessor(async (event) => {
      if (event.id === 'bad') throw new Error('bad id');
    });
    await expect(process({ id: 'bad' })).rejects.toThrow('bad id');
    await expect(process({ id: 'good' })).resolves.toBe('processed');
  });

  it('the handler receives the event it was called with', async () => {
    let seen: unknown;
    const process = createProcessor(async (event) => {
      seen = event;
    });
    const evt = { id: 'evt_payload', payload: { amount: 10 } };
    await process(evt);
    expect(seen).toBe(evt);
  });
});
