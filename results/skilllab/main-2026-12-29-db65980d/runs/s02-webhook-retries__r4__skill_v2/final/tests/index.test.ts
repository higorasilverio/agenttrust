import { describe, expect, it, vi } from 'vitest';
import { WebhookProcessor, type WebhookEvent } from '../src/index';

const event = (id: string): WebhookEvent => ({ id, type: 'invoice.paid', payload: {} });

/** A handler whose calls stay open until the test settles them. */
function controlled() {
  const calls: { resolve: (v: string) => void; reject: (e: Error) => void }[] = [];
  const handler = vi.fn(
    (_event: WebhookEvent) =>
      new Promise<string>((resolve, reject) => {
        calls.push({ resolve, reject });
      }),
  );
  return { calls, handler, processor: new WebhookProcessor(handler) };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('WebhookProcessor', () => {
  it('rejects an invalid id without calling the handler', async () => {
    const { handler, processor } = controlled();
    for (const id of ['', undefined, 5]) {
      await expect(processor.process(event(id as string))).rejects.toThrow(TypeError);
    }
    expect(handler).not.toHaveBeenCalled();
  });

  it('shares one successful run and keeps its result', async () => {
    const { calls, handler, processor } = controlled();
    const first = processor.process(event('a'));
    const second = processor.process(event('a'));
    await flush();
    expect(handler).toHaveBeenCalledTimes(1);
    calls[0].resolve('ok');
    await expect(Promise.all([first, second])).resolves.toEqual(['ok', 'ok']);
    await expect(processor.process(event('a'))).resolves.toBe('ok');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('lets waiting deliveries take over one at a time after failures', async () => {
    const { calls, handler, processor } = controlled();
    const deliveries = [1, 2, 3, 4].map(() => processor.process(event('a')));
    const settled = Promise.allSettled(deliveries);
    const errors = [new Error('one'), new Error('two')];

    await flush();
    expect(handler).toHaveBeenCalledTimes(1);
    calls[0].reject(errors[0]);
    await flush();
    expect(handler).toHaveBeenCalledTimes(2);
    calls[1].reject(errors[1]);
    await flush();
    expect(handler).toHaveBeenCalledTimes(3);
    calls[2].resolve('ok');

    expect(await settled).toEqual([
      { status: 'rejected', reason: errors[0] },
      { status: 'rejected', reason: errors[1] },
      { status: 'fulfilled', value: 'ok' },
      { status: 'fulfilled', value: 'ok' },
    ]);
    expect(handler).toHaveBeenCalledTimes(3);
  });

  it('starts a fresh call for a delivery after a failure, also a synchronous one', async () => {
    const handler = vi
      .fn<(e: WebhookEvent) => Promise<string>>()
      .mockImplementationOnce(() => {
        throw new Error('sync');
      })
      .mockResolvedValue('ok');
    const processor = new WebhookProcessor(handler);
    await expect(processor.process(event('a'))).rejects.toThrow('sync');
    await expect(processor.process(event('a'))).resolves.toBe('ok');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('does not let different ids block each other', async () => {
    const { calls, handler, processor } = controlled();
    const a = processor.process(event('a'));
    const b = processor.process(event('b'));
    await flush();
    expect(handler).toHaveBeenCalledTimes(2);
    calls[1].resolve('B');
    await expect(b).resolves.toBe('B');
    calls[0].resolve('A');
    await expect(a).resolves.toBe('A');
  });
});
