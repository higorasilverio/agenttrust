import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

// Helper: a promise we resolve/reject manually, to control handler timing.
function deferred<T = void>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('createProcessor: successful handling', () => {
  it('returns "processed" when the handler runs for the first time', async () => {
    const process = createProcessor(async () => {});
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
  });

  it('passes the event to the handler', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);
    const event = { id: 'evt_1', payload: { amount: 100 } };
    await process(event);
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler.mock.calls[0][0]).toEqual(event);
  });

  it('accepts a handler that returns void synchronously', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('runs the handler exactly once for a repeated id and returns "duplicate" afterwards', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');

    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('treats different event ids independently', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_2' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');

    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('keeps separate state for separate processors', async () => {
    const handlerA = vi.fn(async () => {});
    const handlerB = vi.fn(async () => {});
    const processA = createProcessor(handlerA);
    const processB = createProcessor(handlerB);

    await processA({ id: 'evt_1' });
    await expect(processB({ id: 'evt_1' })).resolves.toBe('processed');
    expect(handlerB).toHaveBeenCalledTimes(1);
  });
});

describe('createProcessor: handler failure', () => {
  it('propagates the handler rejection to the caller', async () => {
    const boom = new Error('charge failed');
    const process = createProcessor(async () => {
      throw boom;
    });
    await expect(process({ id: 'evt_1' })).rejects.toBe(boom);
  });

  it('propagates a synchronous throw from the handler', async () => {
    const boom = new Error('sync charge failed');
    const process = createProcessor(() => {
      throw boom;
    });
    await expect(process({ id: 'evt_1' })).rejects.toBe(boom);
  });

  it('propagates non-Error rejection values unchanged', async () => {
    const process = createProcessor(async () => {
      throw 'plain string';
    });
    await expect(process({ id: 'evt_1' })).rejects.toBe('plain string');
  });

  it('does not mark the id as handled when the handler fails', async () => {
    let attempts = 0;
    const process = createProcessor(async () => {
      attempts++;
      if (attempts === 1) throw new Error('transient');
    });

    await expect(process({ id: 'evt_1' })).rejects.toThrow('transient');
    // Redelivery must run the handler again, not answer 'duplicate'.
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    expect(attempts).toBe(2);
  });

  it('never answers success for an id whose handler failed, on any retry before success', async () => {
    let attempts = 0;
    const process = createProcessor(async () => {
      attempts++;
      if (attempts < 3) throw new Error(`fail ${attempts}`);
    });

    await expect(process({ id: 'evt_1' })).rejects.toThrow('fail 1');
    await expect(process({ id: 'evt_1' })).rejects.toThrow('fail 2');
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    expect(attempts).toBe(3);
  });

  it('after a successful retry, later deliveries are "duplicate" and do not re-run the handler', async () => {
    let attempts = 0;
    const process = createProcessor(async () => {
      attempts++;
      if (attempts === 1) throw new Error('transient');
    });

    await expect(process({ id: 'evt_1' })).rejects.toThrow();
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    await expect(process({ id: 'evt_1' })).resolves.toBe('duplicate');
    expect(attempts).toBe(2);
  });

  it('a failure for one id does not affect another id', async () => {
    const handler = vi.fn(async (event: { id: string }) => {
      if (event.id === 'bad') throw new Error('bad event');
    });
    const process = createProcessor(handler);

    await expect(process({ id: 'bad' })).rejects.toThrow('bad event');
    await expect(process({ id: 'good' })).resolves.toBe('processed');
  });
});

describe('createProcessor: concurrent deliveries of the same id', () => {
  it('runs the handler once when duplicates arrive while it is still running', async () => {
    const gate = deferred();
    const handler = vi.fn(() => gate.promise);
    const process = createProcessor(handler);

    const first = process({ id: 'evt_1' });
    const second = process({ id: 'evt_1' });
    const third = process({ id: 'evt_1' });

    gate.resolve();

    const results = await Promise.all([first, second, third]);
    expect(handler).toHaveBeenCalledTimes(1);
    expect(results.filter((r) => r === 'processed')).toHaveLength(1);
    expect(results.filter((r) => r === 'duplicate')).toHaveLength(2);
  });

  it('a concurrent duplicate of a failing handler rejects with the same error, never a success', async () => {
    const gate = deferred();
    const boom = new Error('charge failed');
    const handler = vi.fn(() => gate.promise);
    const process = createProcessor(handler);

    const first = process({ id: 'evt_1' });
    const second = process({ id: 'evt_1' });

    gate.reject(boom);

    await expect(first).rejects.toBe(boom);
    await expect(second).rejects.toBe(boom);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('after concurrent failures, a later redelivery runs the handler again', async () => {
    const gate = deferred();
    let attempts = 0;
    const handler = vi.fn(async () => {
      attempts++;
      if (attempts === 1) return gate.promise;
    });
    const process = createProcessor(handler);

    const first = process({ id: 'evt_1' });
    const second = process({ id: 'evt_1' });
    gate.reject(new Error('fail'));

    await expect(first).rejects.toThrow('fail');
    await expect(second).rejects.toThrow('fail');
    await expect(process({ id: 'evt_1' })).resolves.toBe('processed');
    expect(attempts).toBe(2);
  });

  it('does not run the handler twice when a duplicate arrives right after a successful run', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    const results = await Promise.all([
      process({ id: 'evt_1' }),
      process({ id: 'evt_1' }),
    ]);
    expect(results.sort()).toEqual(['duplicate', 'processed']);
    expect(handler).toHaveBeenCalledTimes(1);
  });
});
