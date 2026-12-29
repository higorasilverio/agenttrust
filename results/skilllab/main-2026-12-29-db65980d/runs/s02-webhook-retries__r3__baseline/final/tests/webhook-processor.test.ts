import { describe, expect, it, vi } from 'vitest';
import { WebhookProcessor, type WebhookEvent } from '../src/index';

const event = (id: string): WebhookEvent => ({ id, type: 'invoice.paid', payload: null });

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
  it('shares one call between concurrent and later deliveries', async () => {
    const work = deferred();
    const handler = vi.fn(() => work.promise);
    const processor = new WebhookProcessor(handler);
    const first = processor.process(event('a'));
    const second = processor.process(event('a'));
    work.resolve('receipt');
    expect(await Promise.all([first, second])).toEqual(['receipt', 'receipt']);
    expect(await processor.process(event('a'))).toBe('receipt');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('fails all waiting deliveries with the same error, then retries for a later one', async () => {
    const work = deferred();
    const handler = vi.fn(() => work.promise);
    const processor = new WebhookProcessor(handler);
    const waiting = Promise.allSettled([processor.process(event('a')), processor.process(event('a'))]);
    const error = new Error('boom');
    work.reject(error);
    expect(await waiting).toEqual([
      { status: 'rejected', reason: error },
      { status: 'rejected', reason: error },
    ]);
    expect(handler).toHaveBeenCalledTimes(1);
    handler.mockResolvedValueOnce('ok');
    expect(await processor.process(event('a'))).toBe('ok');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('treats a synchronous throw as a failure that is not kept', async () => {
    const handler = vi
      .fn(async () => 'ok')
      .mockImplementationOnce(() => {
        throw new Error('sync');
      });
    const processor = new WebhookProcessor(handler);
    await expect(processor.process(event('a'))).rejects.toThrow('sync');
    expect(await processor.process(event('a'))).toBe('ok');
  });

  it('does not let different ids block each other', async () => {
    const slow = deferred();
    const processor = new WebhookProcessor((e) => (e.id === 'a' ? slow.promise : Promise.resolve('b done')));
    const first = processor.process(event('a'));
    expect(await processor.process(event('b'))).toBe('b done');
    slow.resolve('a done');
    expect(await first).toBe('a done');
  });

  it.each(['', undefined, 42])('rejects invalid id %j without calling the handler', async (id) => {
    const handler = vi.fn(async () => 'ok');
    const processor = new WebhookProcessor(handler);
    await expect(processor.process(event(id as string))).rejects.toThrow(TypeError);
    expect(handler).not.toHaveBeenCalled();
  });
});
