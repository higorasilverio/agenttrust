import { describe, it, expect, vi } from 'vitest';
import { createProcessor, type WebhookEvent } from '../src/index';

const event = (id: string): WebhookEvent => ({ id, payload: { id } });

function deferred() {
  let resolve!: () => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('createProcessor', () => {
  it('runs the handler and returns processed for a new event', async () => {
    const handler = vi.fn();
    const process = createProcessor(handler);

    await expect(process(event('evt_1'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith(event('evt_1'));
  });

  it('returns duplicate and does not rerun the handler for a repeated event', async () => {
    const handler = vi.fn();
    const process = createProcessor(handler);

    await process(event('evt_1'));
    await expect(process(event('evt_1'))).resolves.toBe('duplicate');
    await expect(process(event('evt_1'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('treats different event ids independently', async () => {
    const handler = vi.fn();
    const process = createProcessor(handler);

    await expect(process(event('a'))).resolves.toBe('processed');
    await expect(process(event('b'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('supports synchronous handlers', async () => {
    const handler = vi.fn(() => undefined);
    const process = createProcessor(handler);

    await expect(process(event('sync'))).resolves.toBe('processed');
    await expect(process(event('sync'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('rejects with the handler error when the handler fails', async () => {
    const boom = new Error('provider down');
    const process = createProcessor(() => {
      throw boom;
    });

    await expect(process(event('evt_fail'))).rejects.toBe(boom);
  });

  it('rejects with the handler error for an async failure', async () => {
    const boom = new Error('async boom');
    const process = createProcessor(async () => {
      throw boom;
    });

    await expect(process(event('evt_async_fail'))).rejects.toBe(boom);
  });

  it('reruns the handler when a previously failed event is redelivered', async () => {
    const handler = vi
      .fn<(e: WebhookEvent) => void>()
      .mockImplementationOnce(() => {
        throw new Error('first attempt fails');
      })
      .mockImplementationOnce(() => undefined);
    const process = createProcessor(handler);

    await expect(process(event('evt_retry'))).rejects.toThrow('first attempt fails');
    await expect(process(event('evt_retry'))).resolves.toBe('processed');
    await expect(process(event('evt_retry'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('never reports success for an event whose handler failed, even with concurrent deliveries', async () => {
    const gate = deferred();
    const boom = new Error('gate failed');
    const handler = vi.fn(async () => {
      await gate.promise;
    });
    const process = createProcessor(handler);

    const first = process(event('evt_conc'));
    const second = process(event('evt_conc'));

    gate.reject(boom);

    await expect(first).rejects.toBe(boom);
    await expect(second).rejects.toBe(boom);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('runs the handler only once for concurrent deliveries that succeed', async () => {
    const gate = deferred();
    const handler = vi.fn(async () => {
      await gate.promise;
    });
    const process = createProcessor(handler);

    const first = process(event('evt_par'));
    const second = process(event('evt_par'));
    const third = process(event('evt_par'));

    gate.resolve();

    await expect(first).resolves.toBe('processed');
    await expect(second).resolves.toBe('duplicate');
    await expect(third).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('keeps separate processors independent of each other', async () => {
    const h1 = vi.fn();
    const h2 = vi.fn();
    const p1 = createProcessor(h1);
    const p2 = createProcessor(h2);

    await p1(event('same'));
    await expect(p2(event('same'))).resolves.toBe('processed');
    expect(h1).toHaveBeenCalledTimes(1);
    expect(h2).toHaveBeenCalledTimes(1);
  });
});
