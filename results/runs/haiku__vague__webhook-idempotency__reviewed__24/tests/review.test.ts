import { describe, it, expect, vi } from 'vitest';
import { createProcessor, type WebhookEvent } from '../src/index';

const ev = (id: string): WebhookEvent => ({ id, payload: { id } });

// Resolves after the current macrotask queue has drained.
const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

function deferred<T = void>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('createProcessor: basic once-per-id semantics', () => {
  it('first call for an id runs the handler and resolves "processed"', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process(ev('e1'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('a later call for the same id resolves "duplicate" and does not run the handler again', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await process(ev('e1'));
    await expect(process(ev('e1'))).resolves.toBe('duplicate');
    await expect(process(ev('e1'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('different event ids are processed independently', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process(ev('a'))).resolves.toBe('processed');
    await expect(process(ev('b'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
    expect(handler.mock.calls[0][0].id).toBe('a');
    expect(handler.mock.calls[1][0].id).toBe('b');
  });

  it('a synchronous handler (returning void) is supported', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);

    await expect(process(ev('s1'))).resolves.toBe('processed');
    await expect(process(ev('s1'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });
});

describe('createProcessor: handler failure', () => {
  it('the caller receives the handler error unchanged (same object)', async () => {
    const boom = new Error('boom');
    const process = createProcessor(async () => {
      throw boom;
    });

    let caught: unknown;
    try {
      await process(ev('f1'));
    } catch (e) {
      caught = e;
    }
    expect(caught).toBe(boom);
  });

  it('a non-Error value thrown by the handler is rethrown unchanged', async () => {
    const process = createProcessor(async () => {
      throw 'plain string failure';
    });

    await expect(process(ev('f2'))).rejects.toBe('plain string failure');
  });

  it('a synchronously throwing handler rejects the returned promise with its error', async () => {
    const boom = new Error('sync boom');
    const process = createProcessor(() => {
      throw boom;
    });

    const result = process(ev('f3'));
    await expect(result).rejects.toBe(boom);
  });

  it('a failed event is not reported as processed or duplicate on the failing call', async () => {
    const process = createProcessor(async () => {
      throw new Error('nope');
    });

    const outcome = await process(ev('f4')).then(
      (v) => ({ ok: true as const, v }),
      () => ({ ok: false as const }),
    );
    expect(outcome.ok).toBe(false);
  });

  it('after a failure, redelivery of the same id runs the handler again and can resolve "processed"', async () => {
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('transient'))
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process(ev('r1'))).rejects.toThrow('transient');
    await expect(process(ev('r1'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('after a failure and a successful redelivery, further calls are "duplicate"', async () => {
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('transient'))
      .mockResolvedValue(undefined);
    const process = createProcessor(handler);

    await expect(process(ev('r2'))).rejects.toThrow();
    await expect(process(ev('r2'))).resolves.toBe('processed');
    await expect(process(ev('r2'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('a failure for one id does not affect a different id', async () => {
    const handler = vi.fn(async (event: WebhookEvent) => {
      if (event.id === 'bad') throw new Error('bad event');
    });
    const process = createProcessor(handler);

    await expect(process(ev('bad'))).rejects.toThrow('bad event');
    await expect(process(ev('good'))).resolves.toBe('processed');
    await expect(process(ev('good'))).resolves.toBe('duplicate');
  });
});

describe('createProcessor: concurrency', () => {
  it('concurrent calls for one id run the handler exactly once and exactly one resolves "processed"', async () => {
    const gate = deferred<void>();
    const handler = vi.fn(() => gate.promise);
    const process = createProcessor(handler);

    const calls = [process(ev('c1')), process(ev('c1')), process(ev('c1'))];
    gate.resolve();
    const results = await Promise.all(calls);

    expect(handler).toHaveBeenCalledTimes(1);
    expect(results.filter((r) => r === 'processed')).toHaveLength(1);
    expect(results.filter((r) => r === 'duplicate')).toHaveLength(2);
  });

  it('a call made while the handler is still running does not resolve before the handler finishes', async () => {
    const gate = deferred<void>();
    const process = createProcessor(() => gate.promise);

    const first = process(ev('c2'));
    let secondSettled = false;
    const second = process(ev('c2')).then((r) => {
      secondSettled = true;
      return r;
    });

    await tick();
    await tick();
    expect(secondSettled).toBe(false);

    gate.resolve();
    await expect(first).resolves.toBe('processed');
    await expect(second).resolves.toBe('duplicate');
  });

  it('a concurrent call during a run that fails receives the error, not "duplicate" or "processed"', async () => {
    const gate = deferred<void>();
    const boom = new Error('fails later');
    const handler = vi
      .fn<() => Promise<void>>()
      .mockImplementationOnce(() => gate.promise)
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    const first = process(ev('c3'));
    const second = process(ev('c3'));
    gate.reject(boom);

    await expect(first).rejects.toBe(boom);
    await expect(second).rejects.toBe(boom);
  });

  it('after concurrent waiters receive a failure, a new delivery runs the handler again', async () => {
    const gate = deferred<void>();
    const handler = vi
      .fn<() => Promise<void>>()
      .mockImplementationOnce(() => gate.promise)
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    const first = process(ev('c4'));
    const second = process(ev('c4'));
    gate.reject(new Error('x'));
    await expect(first).rejects.toThrow();
    await expect(second).rejects.toThrow();

    await expect(process(ev('c4'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('concurrent calls for different ids each run their own handler', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    const results = await Promise.all([process(ev('x')), process(ev('y')), process(ev('z'))]);
    expect(results).toEqual(['processed', 'processed', 'processed']);
    expect(handler).toHaveBeenCalledTimes(3);
  });
});
