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

const event = (id: string): WebhookEvent => ({ id, payload: { id } });

// Rule 1: first time an event id is seen, run the handler and resolve 'processed'.
describe('rule 1: first delivery', () => {
  it('runs the handler with the event and resolves processed', async () => {
    const handler = vi.fn().mockResolvedValue(undefined);
    const process = createProcessor(handler);
    const e = event('evt_1');

    await expect(process(e)).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith(e);
  });
});

// Rule 2: already processed with success -> do not run handler, resolve 'duplicate'.
describe('rule 2: already processed', () => {
  it('resolves duplicate without running the handler again', async () => {
    const handler = vi.fn().mockResolvedValue(undefined);
    const process = createProcessor(handler);

    await process(event('evt_1'));
    await expect(process(event('evt_1'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });
});

// Rule 3: concurrent call while the same id is in progress waits for that attempt.
describe('rule 3: concurrent delivery', () => {
  it('runs the handler once; the waiting call resolves duplicate when the attempt succeeds', async () => {
    const gate = deferred();
    const handler = vi.fn(() => gate.promise);
    const process = createProcessor(handler);

    const first = process(event('evt_1'));
    const second = process(event('evt_1'));

    gate.resolve();

    await expect(first).resolves.toBe('processed');
    await expect(second).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('rejects the waiting call with the same error when the in-progress attempt fails', async () => {
    const gate = deferred();
    const error = new Error('boom');
    const handler = vi.fn(() => gate.promise);
    const process = createProcessor(handler);

    const first = process(event('evt_1'));
    const second = process(event('evt_1'));

    gate.reject(error);

    await expect(first).rejects.toBe(error);
    await expect(second).rejects.toBe(error);
    expect(handler).toHaveBeenCalledTimes(1);
  });
});

// Rule 4: handler failure rejects with its error; not marked processed; retry runs again.
describe('rule 4: handler failure', () => {
  it('rejects with the handler error and allows a later retry to run the handler again', async () => {
    const error = new Error('temporary');
    const handler = vi
      .fn<(e: WebhookEvent) => Promise<void>>()
      .mockRejectedValueOnce(error)
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process(event('evt_1'))).rejects.toBe(error);
    await expect(process(event('evt_1'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });
});

// Rule 5: synchronous throw is a failure, and process never throws synchronously.
describe('rule 5: failure modes', () => {
  it('treats a synchronous throw as a rejection, without throwing synchronously', async () => {
    const error = new Error('sync boom');
    const handler = vi.fn(() => {
      throw error;
    });
    const process = createProcessor(handler);

    let result: Promise<unknown> | undefined;
    expect(() => {
      result = process(event('evt_1'));
    }).not.toThrow();
    expect(result).toBeInstanceOf(Promise);
    await expect(result).rejects.toBe(error);
  });

  it('treats a returned rejected promise as a failure', async () => {
    const error = new Error('async boom');
    const process = createProcessor(async () => {
      throw error;
    });

    await expect(process(event('evt_1'))).rejects.toBe(error);
  });

  it('allows a retry after a synchronous throw', async () => {
    const handler = vi
      .fn<(e: WebhookEvent) => void>()
      .mockImplementationOnce(() => {
        throw new Error('sync');
      })
      .mockImplementationOnce(() => undefined);
    const process = createProcessor(handler);

    await expect(process(event('evt_1'))).rejects.toThrow('sync');
    await expect(process(event('evt_1'))).resolves.toBe('processed');
  });
});

// Rule 6: different ids are independent; a slow event must not block another.
describe('rule 6: independent event ids', () => {
  it('does not block a different event while another is slow', async () => {
    const slow = deferred();
    const handler = vi.fn((e: WebhookEvent) => (e.id === 'slow' ? slow.promise : undefined));
    const process = createProcessor(handler);

    const slowCall = process(event('slow'));
    await expect(process(event('fast'))).resolves.toBe('processed');

    slow.resolve();
    await expect(slowCall).resolves.toBe('processed');
  });
});

// Rule 7: each processor has its own state.
describe('rule 7: processor state isolation', () => {
  it('does not share processed state between processors', async () => {
    const handlerA = vi.fn().mockResolvedValue(undefined);
    const handlerB = vi.fn().mockResolvedValue(undefined);
    const a = createProcessor(handlerA);
    const b = createProcessor(handlerB);

    await a(event('evt_1'));
    await expect(b(event('evt_1'))).resolves.toBe('processed');
    expect(handlerB).toHaveBeenCalledTimes(1);
  });
});
