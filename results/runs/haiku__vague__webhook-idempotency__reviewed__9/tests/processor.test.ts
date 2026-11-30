import { describe, it, expect, vi } from 'vitest';
import { createProcessor, type WebhookEvent } from '../src/index';

const ev = (id: string): WebhookEvent => ({ id });

function deferred<T = void>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('createProcessor', () => {
  it('runs the handler once and returns processed, then duplicate', async () => {
    const handler = vi.fn();
    const process = createProcessor(handler);

    expect(await process(ev('a'))).toBe('processed');
    expect(await process(ev('a'))).toBe('duplicate');
    expect(await process(ev('a'))).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith(ev('a'));
  });

  it('tracks each event id independently', async () => {
    const handler = vi.fn();
    const process = createProcessor(handler);

    expect(await process(ev('a'))).toBe('processed');
    expect(await process(ev('b'))).toBe('processed');
    expect(await process(ev('a'))).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('supports async handlers', async () => {
    const handler = vi.fn(async () => {
      await new Promise((r) => setTimeout(r, 5));
    });
    const process = createProcessor(handler);

    expect(await process(ev('a'))).toBe('processed');
    expect(await process(ev('a'))).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('rejects with the handler error when the handler throws, and does not mark the event done', async () => {
    const boom = new Error('boom');
    const handler = vi.fn().mockRejectedValueOnce(boom).mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process(ev('a'))).rejects.toBe(boom);
    // Redelivery must run the handler again.
    expect(await process(ev('a'))).toBe('processed');
    expect(await process(ev('a'))).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('propagates synchronous throws from the handler as rejections', async () => {
    const boom = new Error('sync boom');
    const handler = vi.fn(() => {
      throw boom;
    });
    const process = createProcessor(handler);

    await expect(process(ev('a'))).rejects.toBe(boom);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('never returns success for an event whose handler failed, even with concurrent calls', async () => {
    const boom = new Error('fail');
    const gate = deferred();
    const handler = vi.fn(async () => {
      await gate.promise;
      throw boom;
    });
    const process = createProcessor(handler);

    const first = process(ev('a'));
    const second = process(ev('a'));

    gate.resolve();

    await expect(first).rejects.toBe(boom);
    await expect(second).rejects.toBe(boom);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('answers a concurrent duplicate with duplicate once the first run succeeds', async () => {
    const gate = deferred();
    const handler = vi.fn(async () => {
      await gate.promise;
    });
    const process = createProcessor(handler);

    const first = process(ev('a'));
    const second = process(ev('a'));

    gate.resolve();

    expect(await first).toBe('processed');
    expect(await second).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('after a failed concurrent run, a later delivery runs the handler again', async () => {
    const boom = new Error('fail once');
    const handler = vi
      .fn()
      .mockRejectedValueOnce(boom)
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    const results = await Promise.allSettled([process(ev('a')), process(ev('a'))]);
    expect(results[0].status).toBe('rejected');
    expect(results[1].status).toBe('rejected');

    expect(await process(ev('a'))).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });
});
