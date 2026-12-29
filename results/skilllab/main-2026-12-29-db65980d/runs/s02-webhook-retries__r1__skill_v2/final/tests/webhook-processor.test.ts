import { describe, expect, it, vi } from 'vitest';
import { WebhookProcessor, type WebhookEvent } from '../src/index';

const event = (id: string): WebhookEvent => ({ id, type: 'invoice.paid', payload: {} });

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('WebhookProcessor', () => {
  it.each(['', undefined, 42, null])('rejects id %j without calling the handler', async (id) => {
    const handler = vi.fn(async () => 'ok');
    const processor = new WebhookProcessor(handler);

    await expect(processor.process(event(id as string))).rejects.toThrow(TypeError);
    expect(handler).not.toHaveBeenCalled();
  });

  it('shares one call between concurrent deliveries and keeps the result', async () => {
    const work = deferred<object>();
    const handler = vi.fn(() => work.promise);
    const processor = new WebhookProcessor(handler);
    const result = {};

    const first = processor.process(event('a'));
    const second = processor.process(event('a'));
    work.resolve(result);

    expect(await first).toBe(result);
    expect(await second).toBe(result);
    expect(await processor.process(event('a'))).toBe(result);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('keeps an undefined result', async () => {
    const handler = vi.fn(async () => undefined);
    const processor = new WebhookProcessor(handler);

    await processor.process(event('a'));
    await processor.process(event('a'));
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('fails all waiting deliveries with the same error, then retries a later one', async () => {
    const work = deferred<string>();
    const handler = vi
      .fn<() => Promise<string>>()
      .mockReturnValueOnce(work.promise)
      .mockResolvedValue('ok');
    const processor = new WebhookProcessor(handler);
    const error = new Error('boom');

    const waiting = Promise.allSettled([1, 2, 3].map(() => processor.process(event('a'))));
    work.reject(error);

    expect(await waiting).toEqual(Array(3).fill({ status: 'rejected', reason: error }));
    expect(handler).toHaveBeenCalledTimes(1);
    await expect(processor.process(event('a'))).resolves.toBe('ok');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('allows a retry immediately from the rejection callback', async () => {
    const handler = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValue('ok');
    const processor = new WebhookProcessor(handler);

    const retried = processor.process(event('a')).catch(() => processor.process(event('a')));
    await expect(retried).resolves.toBe('ok');
  });

  it('turns a synchronous throw into a rejection and does not keep it', async () => {
    const handler = vi
      .fn<() => Promise<string>>()
      .mockImplementationOnce(() => {
        throw new Error('sync');
      })
      .mockResolvedValue('ok');
    const processor = new WebhookProcessor(handler);

    await expect(processor.process(event('a'))).rejects.toThrow('sync');
    await expect(processor.process(event('a'))).resolves.toBe('ok');
  });

  it('does not block different ids', async () => {
    const slow = deferred<string>();
    const processor = new WebhookProcessor((e) =>
      e.id === 'slow' ? slow.promise : Promise.resolve(e.id),
    );

    const pending = processor.process(event('slow'));
    await expect(processor.process(event('fast'))).resolves.toBe('fast');
    slow.resolve('slow');
    await expect(pending).resolves.toBe('slow');
  });
});
