import { describe, expect, it, vi } from 'vitest';
import { WebhookProcessor, type WebhookEvent } from '../src/index';

const event = (id: string): WebhookEvent => ({ id, type: 'invoice.paid', payload: {} });

function deferred() {
  let resolve!: (value: string) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<string>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('WebhookProcessor', () => {
  it.each(['', undefined, 42])('rejects invalid id %j without calling the handler', async (id) => {
    const handler = vi.fn(async () => 'ok');
    const processor = new WebhookProcessor(handler);
    await expect(processor.process(event(id as string))).rejects.toThrow(TypeError);
    expect(handler).not.toHaveBeenCalled();
  });

  it('shares one call between concurrent deliveries and keeps the result', async () => {
    const d = deferred();
    const handler = vi.fn(() => d.promise);
    const processor = new WebhookProcessor(handler);
    const first = processor.process(event('a'));
    const second = processor.process(event('a'));
    d.resolve('receipt');
    expect(await Promise.all([first, second])).toEqual(['receipt', 'receipt']);
    expect(await processor.process(event('a'))).toBe('receipt');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('fails all waiting deliveries with the same error, then starts fresh', async () => {
    const d = deferred();
    const handler = vi.fn(async () => 'ok').mockImplementationOnce(() => d.promise);
    const processor = new WebhookProcessor(handler);
    const all = Promise.allSettled([1, 2, 3].map(() => processor.process(event('a'))));
    const error = new Error('boom');
    d.reject(error);
    for (const result of await all) {
      expect(result).toEqual({ status: 'rejected', reason: error });
    }
    expect(handler).toHaveBeenCalledTimes(1);
    expect(await processor.process(event('a'))).toBe('ok');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('allows a retry from inside the failure callback', async () => {
    const handler = vi.fn(async () => 'ok').mockRejectedValueOnce(new Error('boom'));
    const processor = new WebhookProcessor(handler);
    const retried = processor.process(event('a')).catch(() => processor.process(event('a')));
    expect(await retried).toBe('ok');
  });

  it('treats a synchronous throw as a failure', async () => {
    const handler = vi.fn(async () => 'ok').mockImplementationOnce(() => {
      throw new Error('sync');
    });
    const processor = new WebhookProcessor(handler);
    await expect(processor.process(event('a'))).rejects.toThrow('sync');
    expect(await processor.process(event('a'))).toBe('ok');
  });

  it('does not let different ids block each other', async () => {
    const processor = new WebhookProcessor((e) =>
      e.id === 'slow' ? new Promise<string>(() => {}) : Promise.resolve('fast'),
    );
    void processor.process(event('slow'));
    expect(await processor.process(event('other'))).toBe('fast');
  });
});
