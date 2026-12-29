import { describe, expect, it, vi } from 'vitest';
import { WebhookProcessor, type WebhookEvent } from '../src/index';

const event = (id: string): WebhookEvent => ({ id, type: 'invoice.paid', payload: {} });
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

/** A handler whose calls stay pending until the test settles them. */
function controlled() {
  const calls: { resolve: (v: string) => void; reject: (e: Error) => void }[] = [];
  const handler = vi.fn(
    (_event: WebhookEvent) =>
      new Promise<string>((resolve, reject) => calls.push({ resolve, reject })),
  );
  return { calls, handler, processor: new WebhookProcessor(handler) };
}

describe('WebhookProcessor', () => {
  it.each(['', undefined, 42])('rejects id %j with a TypeError', async (id) => {
    const { handler, processor } = controlled();
    await expect(processor.process(event(id as string))).rejects.toThrow(TypeError);
    expect(handler).not.toHaveBeenCalled();
  });

  it('shares one successful run with waiting and later deliveries', async () => {
    const { calls, handler, processor } = controlled();
    const first = processor.process(event('a'));
    const second = processor.process(event('a'));
    await tick();
    expect(handler).toHaveBeenCalledTimes(1);
    calls[0].resolve('ok');
    await expect(Promise.all([first, second])).resolves.toEqual(['ok', 'ok']);
    await expect(processor.process(event('a'))).resolves.toBe('ok');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('keeps an undefined result', async () => {
    const handler = vi.fn(async () => undefined);
    const processor = new WebhookProcessor(handler);
    await processor.process(event('a'));
    await processor.process(event('a'));
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('lets waiters retry one at a time, each failing only with its own error', async () => {
    const { calls, handler, processor } = controlled();
    const settled = [1, 2, 3, 4].map(() =>
      processor.process(event('a')).catch((e: Error) => e.message),
    );
    await tick();
    expect(handler).toHaveBeenCalledTimes(1);
    calls[0].reject(new Error('one'));
    await tick();
    expect(handler).toHaveBeenCalledTimes(2);
    calls[1].reject(new Error('two'));
    await tick();
    expect(handler).toHaveBeenCalledTimes(3);
    calls[2].resolve('ok');
    await expect(Promise.all(settled)).resolves.toEqual(['one', 'two', 'ok', 'ok']);
    expect(handler).toHaveBeenCalledTimes(3);
  });

  it('starts a fresh run after a failure', async () => {
    const handler = vi.fn().mockRejectedValueOnce(new Error('boom')).mockResolvedValue('ok');
    const processor = new WebhookProcessor<string>(handler);
    await expect(processor.process(event('a'))).rejects.toThrow('boom');
    await expect(processor.process(event('a'))).resolves.toBe('ok');
  });

  it('treats a synchronous throw as a failure', async () => {
    const handler = vi
      .fn()
      .mockImplementationOnce(() => {
        throw new Error('sync');
      })
      .mockResolvedValue('ok');
    const processor = new WebhookProcessor<string>(handler);
    const first = processor.process(event('a'));
    const second = processor.process(event('a'));
    await expect(first).rejects.toThrow('sync');
    await expect(second).resolves.toBe('ok');
  });

  it('does not let different ids block each other', async () => {
    const { calls, handler, processor } = controlled();
    void processor.process(event('a'));
    const b = processor.process(event('b'));
    await tick();
    expect(handler).toHaveBeenCalledTimes(2);
    calls[1].resolve('b');
    await expect(b).resolves.toBe('b');
  });
});
