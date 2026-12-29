import { describe, expect, it, vi } from 'vitest';
import { WebhookProcessor, type WebhookEvent } from '../src/index';

const event = (id: string): WebhookEvent => ({ id, type: 'invoice.paid', payload: {} });
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

/** A handler whose calls stay pending until the test settles them. */
function controlled() {
  const calls: { resolve: (v: string) => void; reject: (e: Error) => void }[] = [];
  const handler = vi.fn(
    (_: WebhookEvent) =>
      new Promise<string>((resolve, reject) => {
        calls.push({ resolve, reject });
      }),
  );
  return { calls, handler, processor: new WebhookProcessor(handler) };
}

describe('WebhookProcessor', () => {
  it('runs once for concurrent and later deliveries', async () => {
    const { calls, handler, processor } = controlled();
    const first = processor.process(event('a'));
    const second = processor.process(event('a'));
    await tick();
    expect(handler).toHaveBeenCalledTimes(1);
    calls[0].resolve('ok');
    expect(await Promise.all([first, second])).toEqual(['ok', 'ok']);
    expect(await processor.process(event('a'))).toBe('ok');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('keeps an undefined result', async () => {
    const handler = vi.fn(async () => undefined);
    const processor = new WebhookProcessor(handler);
    await processor.process(event('a'));
    await processor.process(event('a'));
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('lets waiting deliveries retry one at a time, each failing only on its own run', async () => {
    const { calls, handler, processor } = controlled();
    const all = Promise.allSettled([1, 2, 3, 4].map(() => processor.process(event('a'))));
    const errors = [new Error('one'), new Error('two')];

    for (const [i, error] of errors.entries()) {
      await tick();
      expect(handler).toHaveBeenCalledTimes(i + 1);
      calls[i].reject(error);
    }
    await tick();
    expect(handler).toHaveBeenCalledTimes(3);
    calls[2].resolve('ok');

    expect(await all).toEqual([
      { status: 'rejected', reason: errors[0] },
      { status: 'rejected', reason: errors[1] },
      { status: 'fulfilled', value: 'ok' },
      { status: 'fulfilled', value: 'ok' },
    ]);
    expect(handler).toHaveBeenCalledTimes(3);
  });

  it('starts a fresh call after a failure, including a synchronous throw', async () => {
    const handler = vi
      .fn<(e: WebhookEvent) => Promise<string>>()
      .mockImplementationOnce(() => {
        throw new Error('boom');
      })
      .mockResolvedValue('ok');
    const processor = new WebhookProcessor(handler);
    await expect(processor.process(event('a'))).rejects.toThrow('boom');
    expect(await processor.process(event('a'))).toBe('ok');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('does not let different ids block each other', async () => {
    const { calls, processor } = controlled();
    void processor.process(event('a'));
    const b = processor.process(event('b'));
    await tick();
    calls[1].resolve('b');
    expect(await b).toBe('b');
  });

  it.each(['', undefined, 5])('rejects invalid id %j', async (id) => {
    const { handler, processor } = controlled();
    await expect(processor.process(event(id as string))).rejects.toThrow(TypeError);
    expect(handler).not.toHaveBeenCalled();
  });
});
