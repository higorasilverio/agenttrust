import { describe, expect, it, vi } from 'vitest';
import { WebhookProcessor, type WebhookEvent } from '../src/index';

const event = (id: string): WebhookEvent => ({ id, type: 'invoice.paid', payload: {} });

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
  it('runs one call for concurrent deliveries and keeps the result', async () => {
    const work = deferred<string>();
    const handler = vi.fn(() => work.promise);
    const processor = new WebhookProcessor(handler);

    const first = processor.process(event('a'));
    const second = processor.process(event('a'));
    work.resolve('receipt');

    await expect(first).resolves.toBe('receipt');
    await expect(second).resolves.toBe('receipt');
    await expect(processor.process(event('a'))).resolves.toBe('receipt');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('fails all waiters with the same error, then retries on a later delivery', async () => {
    const work = deferred<string>();
    const handler = vi
      .fn<() => Promise<string>>()
      .mockReturnValueOnce(work.promise)
      .mockResolvedValue('ok');
    const processor = new WebhookProcessor(handler);
    const error = new Error('boom');

    const results = Promise.allSettled([1, 2, 3].map(() => processor.process(event('a'))));
    work.reject(error);

    for (const result of await results) {
      expect(result).toEqual({ status: 'rejected', reason: error });
    }
    expect(handler).toHaveBeenCalledTimes(1);
    await expect(processor.process(event('a'))).resolves.toBe('ok');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('allows a retry from inside the rejection callback', async () => {
    const handler = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValue('ok');
    const processor = new WebhookProcessor(handler);

    await expect(
      processor.process(event('a')).catch(() => processor.process(event('a'))),
    ).resolves.toBe('ok');
  });

  it('treats a synchronous throw as a failure', async () => {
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

  it('does not let different ids block each other', async () => {
    const processor = new WebhookProcessor((e) =>
      e.id === 'slow' ? new Promise<string>(() => {}) : Promise.resolve(e.id),
    );

    void processor.process(event('slow'));
    await expect(processor.process(event('fast'))).resolves.toBe('fast');
  });

  it.each(['', undefined, 42])('rejects invalid id %j', async (id) => {
    const handler = vi.fn(async () => 'ok');
    const processor = new WebhookProcessor(handler);

    await expect(processor.process(event(id as string))).rejects.toThrow(TypeError);
    expect(handler).not.toHaveBeenCalled();
  });
});
