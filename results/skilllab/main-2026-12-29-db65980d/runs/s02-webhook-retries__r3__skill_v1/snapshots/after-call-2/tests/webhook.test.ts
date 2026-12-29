import { describe, expect, it, vi } from 'vitest';
import { WebhookProcessor, type WebhookEvent } from '../src/index';

const event = (id: string): WebhookEvent => ({ id, type: 'invoice.paid', payload: null });

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('WebhookProcessor', () => {
  it.each(['', undefined, null, 42])('rejects id %j with a TypeError', async (id) => {
    const handler = vi.fn(async () => 'ok');
    const processor = new WebhookProcessor(handler);
    await expect(processor.process(event(id as string))).rejects.toThrow(TypeError);
    expect(handler).not.toHaveBeenCalled();
  });

  it('shares one call between concurrent deliveries and keeps the result', async () => {
    const work = deferred<object>();
    const handler = vi.fn(() => work.promise);
    const processor = new WebhookProcessor(handler);
    const first = processor.process(event('a'));
    const second = processor.process(event('a'));
    const result = {};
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

  it('fails all waiting deliveries with the same error, then starts fresh', async () => {
    const work = deferred<string>();
    const handler = vi
      .fn<() => Promise<string>>()
      .mockReturnValueOnce(work.promise)
      .mockResolvedValue('ok');
    const processor = new WebhookProcessor(handler);
    const settled = Promise.allSettled([1, 2, 3].map(() => processor.process(event('a'))));
    const error = new Error('boom');
    work.reject(error);
    for (const outcome of await settled) {
      expect(outcome.status).toBe('rejected');
      expect((outcome as PromiseRejectedResult).reason).toBe(error);
    }
    expect(handler).toHaveBeenCalledTimes(1);
    await expect(processor.process(event('a'))).resolves.toBe('ok');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('starts fresh for a delivery made as soon as the failure is seen', async () => {
    const handler = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValue('ok');
    const processor = new WebhookProcessor(handler);
    const retried = processor.process(event('a')).catch(() => processor.process(event('a')));
    await expect(retried).resolves.toBe('ok');
  });

  it('treats a synchronous throw as a failure', async () => {
    const error = new Error('sync');
    const handler = vi
      .fn<() => Promise<string>>()
      .mockImplementationOnce(() => {
        throw error;
      })
      .mockResolvedValue('ok');
    const processor = new WebhookProcessor(handler);
    await expect(processor.process(event('a'))).rejects.toBe(error);
    await expect(processor.process(event('a'))).resolves.toBe('ok');
  });

  it('does not block other ids', async () => {
    const processor = new WebhookProcessor((e) =>
      e.id === 'slow' ? new Promise<string>(() => {}) : Promise.resolve(e.id),
    );
    void processor.process(event('slow'));
    await expect(processor.process(event('fast'))).resolves.toBe('fast');
  });
});
