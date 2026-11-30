import { describe, it, expect, vi } from 'vitest';
import { createProcessor, type WebhookEvent } from '../src/index';

const ev = (id: string): WebhookEvent => ({ id, payload: { id } });

// A promise we can resolve/reject from the outside.
function deferred<T = void>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('createProcessor: basic once-per-id behavior', () => {
  it('first call for an id runs the handler and resolves to "processed"', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    await expect(process(ev('evt_1'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('passes the event to the handler', async () => {
    const handler = vi.fn(async (_e: WebhookEvent) => {});
    const process = createProcessor(handler);
    const event = ev('evt_payload');
    await process(event);
    expect(handler).toHaveBeenCalledWith(event);
  });

  it('a second call for an already-succeeded id resolves to "duplicate"', async () => {
    const process = createProcessor(async () => {});
    await process(ev('evt_2'));
    await expect(process(ev('evt_2'))).resolves.toBe('duplicate');
  });

  it('a duplicate call does not run the handler again', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    await process(ev('evt_3'));
    await process(ev('evt_3'));
    await process(ev('evt_3'));
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('handler runs exactly once even when called many times sequentially', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    const results: string[] = [];
    for (let i = 0; i < 5; i++) results.push(await process(ev('evt_seq')));
    expect(results).toEqual(['processed', 'duplicate', 'duplicate', 'duplicate', 'duplicate']);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('different event ids are processed independently', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    await expect(process(ev('a'))).resolves.toBe('processed');
    await expect(process(ev('b'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('a synchronous handler that succeeds resolves to "processed"', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);
    await expect(process(ev('sync_ok'))).resolves.toBe('processed');
    await expect(process(ev('sync_ok'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });
});

describe('createProcessor: handler failure', () => {
  it('the caller receives the handler error (same value) when the handler rejects', async () => {
    const boom = new Error('card declined');
    const process = createProcessor(async () => {
      throw boom;
    });
    await expect(process(ev('fail_1'))).rejects.toBe(boom);
  });

  it('the caller receives the handler error when a synchronous handler throws', async () => {
    const boom = new Error('sync boom');
    const process = createProcessor(() => {
      throw boom;
    });
    await expect(process(ev('fail_sync'))).rejects.toBe(boom);
  });

  it('a non-Error rejection value is propagated unchanged', async () => {
    const process = createProcessor(async () => {
      throw 'string failure';
    });
    await expect(process(ev('fail_str'))).rejects.toBe('string failure');
  });

  it('never resolves to "processed" when the handler failed', async () => {
    const process = createProcessor(async () => {
      throw new Error('nope');
    });
    const outcome = await process(ev('fail_never_success')).then(
      (v) => ({ ok: true as const, v }),
      () => ({ ok: false as const }),
    );
    expect(outcome.ok).toBe(false);
  });

  it('after a failure, a redelivery of the same id runs the handler again', async () => {
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('transient'))
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);
    await expect(process(ev('redeliver'))).rejects.toThrow('transient');
    await expect(process(ev('redeliver'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('after a failure and a successful retry, further calls are "duplicate"', async () => {
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('transient'))
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);
    await expect(process(ev('retry_then_dup'))).rejects.toThrow();
    await process(ev('retry_then_dup'));
    await expect(process(ev('retry_then_dup'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('a failure for one id does not affect a different id', async () => {
    const handler = vi.fn(async (e: WebhookEvent) => {
      if (e.id === 'bad') throw new Error('bad event');
    });
    const process = createProcessor(handler);
    await expect(process(ev('bad'))).rejects.toThrow('bad event');
    await expect(process(ev('good'))).resolves.toBe('processed');
  });

  it('a failed attempt that is retried and fails again keeps reporting the error', async () => {
    const handler = vi.fn(async () => {
      throw new Error('still down');
    });
    const process = createProcessor(handler);
    await expect(process(ev('down'))).rejects.toThrow('still down');
    await expect(process(ev('down'))).rejects.toThrow('still down');
    expect(handler).toHaveBeenCalledTimes(2);
  });
});

describe('createProcessor: concurrency', () => {
  it('concurrent calls for the same id run the handler only once', async () => {
    const gate = deferred<void>();
    const handler = vi.fn(() => gate.promise);
    const process = createProcessor(handler);

    const p1 = process(ev('conc_1'));
    const p2 = process(ev('conc_1'));
    const p3 = process(ev('conc_1'));
    gate.resolve();

    const results = await Promise.all([p1, p2, p3]);
    expect(handler).toHaveBeenCalledTimes(1);
    expect(results.filter((r) => r === 'processed')).toHaveLength(1);
    expect(results.filter((r) => r === 'duplicate')).toHaveLength(2);
  });

  it('a call made while the handler is in flight waits and resolves to "duplicate" once it succeeds', async () => {
    const gate = deferred<void>();
    const process = createProcessor(() => gate.promise);

    const first = process(ev('inflight'));
    const second = process(ev('inflight'));
    let secondSettled = false;
    second.then(() => (secondSettled = true));

    await Promise.resolve();
    await Promise.resolve();
    expect(secondSettled).toBe(false);

    gate.resolve();
    await expect(first).resolves.toBe('processed');
    await expect(second).resolves.toBe('duplicate');
  });

  it('concurrent calls during a failing in-flight attempt all receive the error, and none succeed', async () => {
    const boom = new Error('in-flight failure');
    const gate = deferred<void>();
    const handler = vi.fn(() => gate.promise);
    const process = createProcessor(handler);

    const p1 = process(ev('conc_fail'));
    const p2 = process(ev('conc_fail'));
    gate.reject(boom);

    await expect(p1).rejects.toBe(boom);
    await expect(p2).rejects.toBe(boom);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('after a concurrent failure, a later redelivery runs the handler again', async () => {
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('first try'))
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    const p1 = process(ev('conc_redo'));
    const p2 = process(ev('conc_redo'));
    await expect(p1).rejects.toThrow('first try');
    await expect(p2).rejects.toThrow('first try');

    await expect(process(ev('conc_redo'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('calls for different ids can run concurrently without blocking each other', async () => {
    const gateA = deferred<void>();
    const handler = vi.fn(async (e: WebhookEvent) => {
      if (e.id === 'slow') await gateA.promise;
    });
    const process = createProcessor(handler);

    const slow = process(ev('slow'));
    await expect(process(ev('fast'))).resolves.toBe('processed');
    gateA.resolve();
    await expect(slow).resolves.toBe('processed');
  });
});
