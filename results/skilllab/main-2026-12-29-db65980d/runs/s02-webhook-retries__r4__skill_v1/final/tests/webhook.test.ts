import { describe, expect, it, vi } from 'vitest';
import { WebhookProcessor, type WebhookEvent } from '../src/index';

const event = (id: string): WebhookEvent => ({ id, type: 'invoice.paid', payload: null });
const tick = () => new Promise((r) => setTimeout(r, 0));

/** A processor whose handler runs are settled by hand. */
function setup() {
  const runs: { resolve: (v: string) => void; reject: (e: Error) => void }[] = [];
  const handler = vi.fn(
    (_: WebhookEvent) => new Promise<string>((resolve, reject) => runs.push({ resolve, reject })),
  );
  return { runs, handler, processor: new WebhookProcessor(handler) };
}

describe('WebhookProcessor', () => {
  it('shares one run between concurrent and later deliveries', async () => {
    const { runs, handler, processor } = setup();
    const a = processor.process(event('1'));
    const b = processor.process(event('1'));
    await tick();
    runs[0].resolve('ok');
    expect(await Promise.all([a, b])).toEqual(['ok', 'ok']);
    expect(await processor.process(event('1'))).toBe('ok');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('lets waiters retry one at a time, each failing only with its own error', async () => {
    const { runs, handler, processor } = setup();
    const all = Promise.allSettled([1, 2, 3, 4].map(() => processor.process(event('1'))));
    const errors = [new Error('first'), new Error('second')];
    for (const [i, error] of errors.entries()) {
      await tick();
      expect(handler).toHaveBeenCalledTimes(i + 1);
      runs[i].reject(error);
    }
    await tick();
    expect(handler).toHaveBeenCalledTimes(3);
    runs[2].resolve('ok');
    expect(await all).toEqual([
      { status: 'rejected', reason: errors[0] },
      { status: 'rejected', reason: errors[1] },
      { status: 'fulfilled', value: 'ok' },
      { status: 'fulfilled', value: 'ok' },
    ]);
    expect(handler).toHaveBeenCalledTimes(3);
  });

  it('starts a fresh run after a failure, including a synchronous throw', async () => {
    const handler = vi
      .fn<(e: WebhookEvent) => Promise<string>>()
      .mockImplementationOnce(() => {
        throw new Error('boom');
      })
      .mockResolvedValue('ok');
    const processor = new WebhookProcessor(handler);
    await expect(processor.process(event('1'))).rejects.toThrow('boom');
    await expect(processor.process(event('1'))).resolves.toBe('ok');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('does not let different ids block each other', async () => {
    const { runs, processor } = setup();
    void processor.process(event('1'));
    const b = processor.process(event('2'));
    await tick();
    runs[1].resolve('two');
    expect(await b).toBe('two');
  });

  it.each(['', undefined, 5])('rejects invalid id %j without calling the handler', async (id) => {
    const { handler, processor } = setup();
    await expect(processor.process(event(id as string))).rejects.toThrow(TypeError);
    expect(handler).not.toHaveBeenCalled();
  });
});
