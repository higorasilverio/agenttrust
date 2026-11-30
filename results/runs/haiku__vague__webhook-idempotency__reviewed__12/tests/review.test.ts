import { describe, it, expect, vi } from 'vitest';
import { createProcessor, type WebhookEvent } from '../src/index';

const ev = (id: string): WebhookEvent => ({ id, payload: { id } });

// Deferred promise helper for controlling handler timing.
function deferred<T = void>() {
  let resolve!: (v?: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T | undefined>((res, rej) => {
    resolve = res as (v?: T) => void;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const tick = () => new Promise((r) => setTimeout(r, 10));

describe('createProcessor: once per event id', () => {
  it('runs the handler once when the same event is delivered twice sequentially', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await process(ev('evt_1'));
    await process(ev('evt_1'));

    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('returns "processed" for the first delivery and "duplicate" for the second', async () => {
    const process = createProcessor(async () => {});

    expect(await process(ev('evt_1'))).toBe('processed');
    expect(await process(ev('evt_1'))).toBe('duplicate');
  });

  it('returns "duplicate" for every later delivery, not only the second', async () => {
    const process = createProcessor(async () => {});

    await process(ev('evt_1'));
    expect(await process(ev('evt_1'))).toBe('duplicate');
    expect(await process(ev('evt_1'))).toBe('duplicate');
  });

  it('treats different event ids independently', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    expect(await process(ev('evt_a'))).toBe('processed');
    expect(await process(ev('evt_b'))).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('passes the event object to the handler', async () => {
    const handler = vi.fn(async (_e: WebhookEvent) => {});
    const process = createProcessor(handler);
    const event = { id: 'evt_9', payload: { amount: 100 } };

    await process(event);

    expect(handler).toHaveBeenCalledWith(event);
  });

  it('accepts a synchronous handler', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);

    expect(await process(ev('evt_sync'))).toBe('processed');
    expect(await process(ev('evt_sync'))).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });
});

describe('createProcessor: handler failure', () => {
  it('rejects with the same error the handler threw', async () => {
    const boom = new Error('card declined');
    const process = createProcessor(async () => {
      throw boom;
    });

    await expect(process(ev('evt_f'))).rejects.toBe(boom);
  });

  it('propagates a non-Error value thrown by the handler unchanged', async () => {
    const process = createProcessor(async () => {
      throw 'string failure';
    });

    await expect(process(ev('evt_s'))).rejects.toBe('string failure');
  });

  it('turns a synchronously throwing handler into a rejection, not a thrown exception', async () => {
    const boom = new Error('sync boom');
    const process = createProcessor(() => {
      throw boom;
    });

    let promise: Promise<unknown> | undefined;
    expect(() => {
      promise = process(ev('evt_sync_throw'));
    }).not.toThrow();
    await expect(promise).rejects.toBe(boom);
  });

  it('never returns "processed" or "duplicate" for an event whose handler failed', async () => {
    const process = createProcessor(async () => {
      throw new Error('fail');
    });

    await expect(process(ev('evt_nf'))).rejects.toThrow('fail');
  });

  it('does not mark a failed event as handled, so redelivery runs the handler again', async () => {
    const handler = vi
      .fn<(e: WebhookEvent) => Promise<void>>()
      .mockRejectedValueOnce(new Error('transient'))
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process(ev('evt_retry'))).rejects.toThrow('transient');
    expect(await process(ev('evt_retry'))).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('returns "duplicate" after a failed attempt is followed by a successful one', async () => {
    const handler = vi
      .fn<(e: WebhookEvent) => Promise<void>>()
      .mockRejectedValueOnce(new Error('transient'))
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process(ev('evt_retry2'))).rejects.toThrow();
    await process(ev('evt_retry2'));
    expect(await process(ev('evt_retry2'))).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });
});

describe('createProcessor: concurrent deliveries', () => {
  it('runs the handler once when duplicates arrive concurrently', async () => {
    const gate = deferred();
    const handler = vi.fn(async () => {
      await gate.promise;
    });
    const process = createProcessor(handler);

    const results = Promise.all([
      process(ev('evt_c')),
      process(ev('evt_c')),
      process(ev('evt_c')),
    ]);
    gate.resolve();

    const out = await results;
    expect(handler).toHaveBeenCalledTimes(1);
    expect(out.filter((r) => r === 'processed')).toHaveLength(1);
    expect(out.filter((r) => r === 'duplicate')).toHaveLength(2);
  });

  it('does not answer a concurrent duplicate until the in-flight handler finishes', async () => {
    const gate = deferred();
    const process = createProcessor(async () => {
      await gate.promise;
    });

    const first = process(ev('evt_wait'));
    const second = process(ev('evt_wait'));

    let secondSettled = false;
    second.then(() => {
      secondSettled = true;
    });
    await tick();
    expect(secondSettled).toBe(false);

    gate.resolve();
    expect(await first).toBe('processed');
    expect(await second).toBe('duplicate');
  });

  it('does not report "duplicate" to a concurrent caller when the in-flight handler failed', async () => {
    const gate = deferred();
    const handler = vi
      .fn<(e: WebhookEvent) => Promise<void>>()
      .mockImplementationOnce(async () => {
        await gate.promise;
        throw new Error('first attempt failed');
      })
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    const first = process(ev('evt_cf'));
    const second = process(ev('evt_cf'));
    gate.resolve();

    await expect(first).rejects.toThrow('first attempt failed');
    expect(await second).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('gives exactly one "processed" when the in-flight attempt fails and several duplicates wait', async () => {
    const gate = deferred();
    const handler = vi
      .fn<(e: WebhookEvent) => Promise<void>>()
      .mockImplementationOnce(async () => {
        await gate.promise;
        throw new Error('nope');
      })
      .mockResolvedValue(undefined);
    const process = createProcessor(handler);

    const first = process(ev('evt_multi'));
    const others = [process(ev('evt_multi')), process(ev('evt_multi'))];
    gate.resolve();

    await expect(first).rejects.toThrow('nope');
    const out = await Promise.all(others);
    expect(out.filter((r) => r === 'processed')).toHaveLength(1);
    expect(out.filter((r) => r === 'duplicate')).toHaveLength(1);
    expect(handler).toHaveBeenCalledTimes(2);
  });
});
