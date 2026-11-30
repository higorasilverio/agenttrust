import { describe, it, expect, vi } from 'vitest';
import { createProcessor, type WebhookEvent } from '../src/index';

// Requirements taken from SPEC.md (and what it implies):
// R1  handler runs once per event id
// R2  first successful run answers 'processed'
// R3  later calls for an id that succeeded answer 'duplicate' without running handler
// R4  handler failure: caller gets the handler's error
// R5  failed id is forgotten: a redelivery runs the handler again
// R6  a caller never gets success for an event whose handler did not succeed
// R7  concurrent calls for an in-flight id: handler runs once, the others wait
// R8  concurrent calls waiting on a run that fails: they get the error, not success
// R9  different event ids are independent
// R10 handler may be synchronous; a synchronous throw becomes a rejection
// R11 handler receives the event it was called with
// R12 a non-Error rejection value reaches the caller unchanged
// R13 after a failure and a successful retry, the id is then a duplicate

const ev = (id: string): WebhookEvent => ({ id, payload: { id } });

describe('createProcessor', () => {
  it('R1/R2: first call runs the handler once and answers processed', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process(ev('a'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('R3: a second call for a succeeded id answers duplicate and does not run the handler', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await process(ev('a'));
    await expect(process(ev('a'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('R3: many repeated calls after success never run the handler again', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await process(ev('a'));
    for (let i = 0; i < 5; i++) {
      await expect(process(ev('a'))).resolves.toBe('duplicate');
    }
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('R4: when the handler fails, the caller gets the handler error itself', async () => {
    const boom = new Error('card declined');
    const process = createProcessor(async () => {
      throw boom;
    });

    await expect(process(ev('a'))).rejects.toBe(boom);
  });

  it('R4/R6: a failed call never resolves to processed or duplicate', async () => {
    const process = createProcessor(async () => {
      throw new Error('fail');
    });

    let result: unknown = 'not-settled';
    try {
      result = await process(ev('a'));
    } catch {
      result = 'rejected';
    }
    expect(result).toBe('rejected');
  });

  it('R5: after a failure, a redelivery runs the handler again and can succeed', async () => {
    let attempts = 0;
    const handler = vi.fn(async () => {
      attempts++;
      if (attempts === 1) throw new Error('transient');
    });
    const process = createProcessor(handler);

    await expect(process(ev('a'))).rejects.toThrow('transient');
    await expect(process(ev('a'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('R5/R6: a redelivery that fails again still rejects; it is not reported as success', async () => {
    const handler = vi.fn(async () => {
      throw new Error('still down');
    });
    const process = createProcessor(handler);

    await expect(process(ev('a'))).rejects.toThrow('still down');
    await expect(process(ev('a'))).rejects.toThrow('still down');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('R13: after failure then success, further calls answer duplicate', async () => {
    let attempts = 0;
    const handler = vi.fn(async () => {
      attempts++;
      if (attempts === 1) throw new Error('transient');
    });
    const process = createProcessor(handler);

    await expect(process(ev('a'))).rejects.toThrow();
    await expect(process(ev('a'))).resolves.toBe('processed');
    await expect(process(ev('a'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('R7: concurrent calls for an in-flight id run the handler once; one processed, the rest duplicate', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const handler = vi.fn(async () => {
      await gate;
    });
    const process = createProcessor(handler);

    const calls = [process(ev('a')), process(ev('a')), process(ev('a'))];
    release();
    const results = await Promise.all(calls);

    expect(handler).toHaveBeenCalledTimes(1);
    expect(results.filter((r) => r === 'processed')).toHaveLength(1);
    expect(results.filter((r) => r === 'duplicate')).toHaveLength(2);
  });

  it('R7: a concurrent call does not resolve before the in-flight handler has finished', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    let finished = false;
    const process = createProcessor(async () => {
      await gate;
      finished = true;
    });

    const first = process(ev('a'));
    const second = process(ev('a'));
    let secondSettled = false;
    second.then(() => (secondSettled = true));

    await new Promise((r) => setTimeout(r, 10));
    expect(secondSettled).toBe(false);

    release();
    await first;
    await expect(second).resolves.toBe('duplicate');
    expect(finished).toBe(true);
  });

  it('R8: concurrent calls waiting on a run that fails all get the handler error', async () => {
    const boom = new Error('gateway timeout');
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const handler = vi.fn(async () => {
      await gate;
      throw boom;
    });
    const process = createProcessor(handler);

    const calls = [process(ev('a')), process(ev('a'))].map((p) =>
      p.then(
        (v) => ({ ok: true as const, v }),
        (e: unknown) => ({ ok: false as const, e }),
      ),
    );
    release();
    const results = await Promise.all(calls);

    expect(handler).toHaveBeenCalledTimes(1);
    for (const r of results) {
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.e).toBe(boom);
    }
  });

  it('R8/R5: after a concurrent run fails, a later call retries the handler', async () => {
    let attempts = 0;
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const handler = vi.fn(async () => {
      attempts++;
      if (attempts === 1) {
        await gate;
        throw new Error('fail once');
      }
    });
    const process = createProcessor(handler);

    const first = process(ev('a'));
    const waiter = process(ev('a'));
    release();
    await expect(first).rejects.toThrow('fail once');
    await expect(waiter).rejects.toThrow('fail once');

    await expect(process(ev('a'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('R9: different event ids are processed independently', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process(ev('a'))).resolves.toBe('processed');
    await expect(process(ev('b'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('R9: a failure for one id does not affect another id', async () => {
    const process = createProcessor(async (e) => {
      if (e.id === 'bad') throw new Error('bad event');
    });

    await expect(process(ev('bad'))).rejects.toThrow('bad event');
    await expect(process(ev('good'))).resolves.toBe('processed');
  });

  it('R10: a synchronous handler works', async () => {
    const handler = vi.fn((): void => {});
    const process = createProcessor(handler);

    await expect(process(ev('a'))).resolves.toBe('processed');
    await expect(process(ev('a'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('R10: a synchronously throwing handler is reported as a rejection, not a sync throw', async () => {
    const boom = new Error('sync boom');
    const process = createProcessor(() => {
      throw boom;
    });

    let promise: Promise<unknown> | undefined;
    expect(() => {
      promise = process(ev('a'));
    }).not.toThrow();
    await expect(promise).rejects.toBe(boom);
  });

  it('R11: handler receives the event passed to process', async () => {
    const handler = vi.fn(async (_e: WebhookEvent) => {});
    const process = createProcessor(handler);
    const event = { id: 'a', payload: { amount: 100 } };

    await process(event);
    expect(handler).toHaveBeenCalledWith(event);
  });

  it('R12: a non-Error rejection value reaches the caller unchanged', async () => {
    const process = createProcessor(async () => {
      throw 'plain string failure';
    });

    await expect(process(ev('a'))).rejects.toBe('plain string failure');
  });
});
