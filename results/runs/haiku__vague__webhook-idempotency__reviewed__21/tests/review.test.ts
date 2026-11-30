import { describe, it, expect, vi } from 'vitest';
import { createProcessor, type WebhookEvent } from '../src/index';

function deferred<T = void>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('createProcessor: run once per event id', () => {
  it('runs the handler on the first delivery and answers processed', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('passes the event to the handler', async () => {
    const handler = vi.fn(async (_e: WebhookEvent) => {});
    const process = createProcessor(handler);
    const event = { id: 'evt_2', payload: { amount: 10 } };
    await process(event);
    expect(handler).toHaveBeenCalledWith(event);
  });

  it('answers duplicate and does not rerun the handler for a redelivery after success', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    await process({ id: 'evt_3' });
    await expect(process({ id: 'evt_3' })).resolves.toBe('duplicate');
    await expect(process({ id: 'evt_3' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('treats different event ids independently', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    await expect(process({ id: 'evt_a' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_b' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('supports a synchronous handler', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);
    await expect(process({ id: 'evt_sync' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_sync' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('runs the handler once when the same event arrives concurrently', async () => {
    const gate = deferred();
    const handler = vi.fn(async () => {
      await gate.promise;
    });
    const process = createProcessor(handler);
    const first = process({ id: 'evt_conc' });
    const second = process({ id: 'evt_conc' });
    gate.resolve();
    const results = await Promise.all([first, second]);
    expect(handler).toHaveBeenCalledTimes(1);
    expect(results.sort()).toEqual(['duplicate', 'processed']);
  });
});

describe('createProcessor: handler failure', () => {
  it('rejects with the handler error itself', async () => {
    const err = new Error('card declined');
    const process = createProcessor(async () => {
      throw err;
    });
    await expect(process({ id: 'evt_f1' })).rejects.toBe(err);
  });

  it('propagates a synchronous throw from the handler as a rejection', async () => {
    const err = new Error('sync boom');
    const process = createProcessor(() => {
      throw err;
    });
    await expect(process({ id: 'evt_f2' })).rejects.toBe(err);
  });

  it('never answers success for an event whose handler failed', async () => {
    const process = createProcessor(async () => {
      throw new Error('nope');
    });
    let answered: unknown = 'not-called';
    try {
      answered = await process({ id: 'evt_f3' });
    } catch {
      answered = 'error';
    }
    expect(answered).toBe('error');
  });

  it('re-runs the handler when the failed event is redelivered', async () => {
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('transient'))
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);
    await expect(process({ id: 'evt_retry' })).rejects.toThrow('transient');
    await expect(process({ id: 'evt_retry' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('after a successful retry, further redeliveries are duplicates', async () => {
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('transient'))
      .mockResolvedValue(undefined);
    const process = createProcessor(handler);
    await expect(process({ id: 'evt_retry2' })).rejects.toThrow();
    await process({ id: 'evt_retry2' });
    await expect(process({ id: 'evt_retry2' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('a waiter that arrives during a failing run gets the error, not a success', async () => {
    const gate = deferred();
    const err = new Error('failed midway');
    const handler = vi.fn(async () => {
      await gate.promise;
      throw err;
    });
    const process = createProcessor(handler);
    const first = process({ id: 'evt_wf' });
    const second = process({ id: 'evt_wf' });
    gate.resolve();
    await expect(first).rejects.toBe(err);
    await expect(second).rejects.toBe(err);
    expect(handler).toHaveBeenCalledTimes(1);
  });
});
