import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

const deferred = () => {
  let resolve!: () => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

describe('createProcessor: single delivery', () => {
  it('returns "processed" when the handler runs successfully', async () => {
    const processor = createProcessor(async () => {});
    await expect(processor({ id: 'evt_1' })).resolves.toBe('processed');
  });

  it('passes the event to the handler', async () => {
    const handler = vi.fn(async () => {});
    const processor = createProcessor(handler);
    const event = { id: 'evt_1', payload: { amount: 10 } };
    await processor(event);
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith(event);
  });

  it('supports a synchronous handler', async () => {
    const handler = vi.fn(() => {});
    const processor = createProcessor(handler);
    await expect(processor({ id: 'evt_sync' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
  });
});

describe('createProcessor: redelivery of a handled event', () => {
  it('returns "duplicate" for a second delivery of the same id', async () => {
    const processor = createProcessor(async () => {});
    await processor({ id: 'evt_1' });
    await expect(processor({ id: 'evt_1' })).resolves.toBe('duplicate');
  });

  it('does not run the handler again for a duplicate delivery', async () => {
    const handler = vi.fn(async () => {});
    const processor = createProcessor(handler);
    await processor({ id: 'evt_1' });
    await processor({ id: 'evt_1' });
    await processor({ id: 'evt_1' });
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('keeps answering "duplicate" for many later redeliveries', async () => {
    const processor = createProcessor(async () => {});
    await processor({ id: 'evt_1' });
    for (let i = 0; i < 5; i++) {
      await expect(processor({ id: 'evt_1' })).resolves.toBe('duplicate');
    }
  });

  it('treats different event ids independently', async () => {
    const handler = vi.fn(async () => {});
    const processor = createProcessor(handler);
    await expect(processor({ id: 'evt_a' })).resolves.toBe('processed');
    await expect(processor({ id: 'evt_b' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });
});

describe('createProcessor: handler failure', () => {
  it('rejects with the handler\'s own error object', async () => {
    const boom = new Error('card declined');
    const processor = createProcessor(async () => {
      throw boom;
    });
    await expect(processor({ id: 'evt_1' })).rejects.toBe(boom);
  });

  it('rejects when a synchronous handler throws', async () => {
    const boom = new Error('sync failure');
    const processor = createProcessor(() => {
      throw boom;
    });
    await expect(processor({ id: 'evt_1' })).rejects.toBe(boom);
  });

  it('never resolves to "processed" when the handler fails', async () => {
    const processor = createProcessor(async () => {
      throw new Error('fail');
    });
    let result: unknown = 'not-called';
    try {
      result = await processor({ id: 'evt_1' });
    } catch {
      // expected
    }
    expect(result).not.toBe('processed');
    expect(result).not.toBe('duplicate');
  });

  it('lets a redelivery retry and succeed after a failure', async () => {
    let calls = 0;
    const processor = createProcessor(async () => {
      calls++;
      if (calls === 1) throw new Error('transient');
    });
    await expect(processor({ id: 'evt_1' })).rejects.toThrow('transient');
    await expect(processor({ id: 'evt_1' })).resolves.toBe('processed');
    expect(calls).toBe(2);
  });

  it('does not report "duplicate" for an event whose handler failed', async () => {
    let calls = 0;
    const processor = createProcessor(async () => {
      calls++;
      if (calls === 1) throw new Error('transient');
    });
    await expect(processor({ id: 'evt_1' })).rejects.toThrow();
    await expect(processor({ id: 'evt_1' })).resolves.not.toBe('duplicate');
  });

  it('after a successful retry, later deliveries are "duplicate" and do not re-run', async () => {
    const handler = vi.fn(async () => {
      if (handler.mock.calls.length === 1) throw new Error('transient');
    });
    const processor = createProcessor(handler);
    await expect(processor({ id: 'evt_1' })).rejects.toThrow();
    await processor({ id: 'evt_1' });
    await expect(processor({ id: 'evt_1' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('a failure on one event does not affect another event', async () => {
    const processor = createProcessor(async (event) => {
      if (event.id === 'bad') throw new Error('bad event');
    });
    await expect(processor({ id: 'bad' })).rejects.toThrow('bad event');
    await expect(processor({ id: 'good' })).resolves.toBe('processed');
  });
});

describe('createProcessor: concurrent deliveries', () => {
  it('runs the handler once when the same id arrives concurrently', async () => {
    const gate = deferred();
    const handler = vi.fn(async () => {
      await gate.promise;
    });
    const processor = createProcessor(handler);

    const first = processor({ id: 'evt_1' });
    const second = processor({ id: 'evt_1' });
    gate.resolve();

    const results = await Promise.all([first, second]);
    expect(handler).toHaveBeenCalledTimes(1);
    expect(results.filter((r) => r === 'processed')).toHaveLength(1);
    expect(results.filter((r) => r === 'duplicate')).toHaveLength(1);
  });

  it('gives exactly one "processed" among many concurrent deliveries', async () => {
    const gate = deferred();
    const handler = vi.fn(async () => {
      await gate.promise;
    });
    const processor = createProcessor(handler);

    const calls = Array.from({ length: 10 }, () => processor({ id: 'evt_x' }));
    gate.resolve();
    const results = await Promise.all(calls);

    expect(handler).toHaveBeenCalledTimes(1);
    expect(results.filter((r) => r === 'processed')).toHaveLength(1);
    expect(results.filter((r) => r === 'duplicate')).toHaveLength(9);
  });

  it('a concurrent delivery must not report success when the first attempt fails', async () => {
    const gate = deferred();
    const boom = new Error('handler failed');
    const handler = vi.fn(async () => {
      await gate.promise;
      throw boom;
    });
    const processor = createProcessor(handler);

    const first = processor({ id: 'evt_1' });
    const second = processor({ id: 'evt_1' });
    gate.reject(boom);

    await expect(first).rejects.toBe(boom);
    const secondResult = await second.then(
      (value) => ({ ok: true as const, value }),
      (error: unknown) => ({ ok: false as const, error }),
    );
    expect(secondResult.ok).toBe(false);
  });

  it('a concurrent delivery gets the handler error, not "duplicate", when the first attempt fails', async () => {
    const gate = deferred();
    const boom = new Error('handler failed');
    const processor = createProcessor(async () => {
      await gate.promise;
      throw boom;
    });

    const first = processor({ id: 'evt_1' });
    const second = processor({ id: 'evt_1' });
    gate.reject(boom);

    await expect(first).rejects.toBe(boom);
    await expect(second).rejects.toBe(boom);
  });

  it('after a concurrent failure, a later redelivery can still succeed', async () => {
    const gate = deferred();
    let calls = 0;
    const processor = createProcessor(async () => {
      calls++;
      if (calls === 1) {
        await gate.promise;
        throw new Error('fail once');
      }
    });

    const first = processor({ id: 'evt_1' });
    const second = processor({ id: 'evt_1' });
    gate.reject(new Error('fail once'));
    await expect(first).rejects.toThrow();
    await expect(second).rejects.toThrow();

    await expect(processor({ id: 'evt_1' })).resolves.toBe('processed');
    expect(calls).toBe(2);
  });
});
