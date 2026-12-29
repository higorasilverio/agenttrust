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
    const result = {};

    const first = processor.process(event('a'));
    const second = processor.process(event('a'));
    work.resolve(result);

    expect(await first).toBe(result);
    expect(await second).toBe(result);
    expect(await processor.process(event('a'))).toBe(result);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('fails all waiting deliveries with the same error, then retries a later one', async () => {
    const work = deferred<string>();
    const handler = vi.fn(async () => 'ok').mockImplementationOnce(() => work.promise);
    const processor = new WebhookProcessor(handler);
    const error = new Error('boom');

    const settled = Promise.allSettled([processor.process(event('a')), processor.process(event('a'))]);
    work.reject(error);

    expect(await settled).toEqual([
      { status: 'rejected', reason: error },
      { status: 'rejected', reason: error },
    ]);
    expect(handler).toHaveBeenCalledTimes(1);
    await expect(processor.process(event('a'))).resolves.toBe('ok');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('starts fresh for a delivery made as soon as the failure is seen', async () => {
    const handler = vi.fn(async () => 'ok').mockRejectedValueOnce(new Error('boom'));
    const processor = new WebhookProcessor(handler);

    await expect(processor.process(event('a')).catch(() => processor.process(event('a')))).resolves.toBe('ok');
  });

  it('treats a synchronous throw as a failure that is not kept', async () => {
    const handler = vi.fn(async () => 'ok').mockImplementationOnce(() => {
      throw new Error('sync');
    });
    const processor = new WebhookProcessor(handler);

    await expect(processor.process(event('a'))).rejects.toThrow('sync');
    await expect(processor.process(event('a'))).resolves.toBe('ok');
  });

  it('does not let one id block another', async () => {
    const processor = new WebhookProcessor((e) =>
      e.id === 'slow' ? new Promise<string>(() => {}) : Promise.resolve(e.id),
    );
    void processor.process(event('slow'));

    await expect(processor.process(event('fast'))).resolves.toBe('fast');
  });
});
