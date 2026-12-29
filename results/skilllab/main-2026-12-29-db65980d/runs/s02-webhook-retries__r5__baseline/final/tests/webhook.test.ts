import { describe, expect, it, vi } from 'vitest';
import { WebhookProcessor, type WebhookEvent } from '../src/index';

const event = (id: string): WebhookEvent => ({ id, type: 'invoice.paid', payload: {} });

/** A handler whose runs are settled by hand. */
function controlled() {
  const runs: { resolve: (v: string) => void; reject: (e: Error) => void }[] = [];
  const handler = vi.fn(
    (_: WebhookEvent) => new Promise<string>((resolve, reject) => runs.push({ resolve, reject })),
  );
  return { runs, handler, processor: new WebhookProcessor(handler) };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

describe('WebhookProcessor', () => {
  it('runs once for concurrent and later deliveries', async () => {
    const { runs, handler, processor } = controlled();
    const a = processor.process(event('1'));
    const b = processor.process(event('1'));
    await flush();
    expect(handler).toHaveBeenCalledTimes(1);
    runs[0].resolve('ok');
    expect(await Promise.all([a, b])).toEqual(['ok', 'ok']);
    expect(await processor.process(event('1'))).toBe('ok');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('lets waiting deliveries retry one at a time, each failing only on its own run', async () => {
    const { runs, handler, processor } = controlled();
    const settled = Promise.allSettled([1, 2, 3, 4].map(() => processor.process(event('1'))));
    const errors = [new Error('first'), new Error('second')];
    for (const [i, error] of errors.entries()) {
      await flush();
      expect(handler).toHaveBeenCalledTimes(i + 1);
      runs[i].reject(error);
    }
    await flush();
    expect(handler).toHaveBeenCalledTimes(3);
    runs[2].resolve('ok');
    expect(await settled).toEqual([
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
    expect(await processor.process(event('1'))).toBe('ok');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('keeps an undefined result', async () => {
    const handler = vi.fn(async (_: WebhookEvent) => undefined);
    const processor = new WebhookProcessor(handler);
    await processor.process(event('1'));
    await processor.process(event('1'));
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('does not block different ids', async () => {
    const { runs, handler, processor } = controlled();
    const a = processor.process(event('1'));
    const b = processor.process(event('2'));
    await flush();
    expect(handler).toHaveBeenCalledTimes(2);
    runs[1].resolve('b');
    expect(await b).toBe('b');
    runs[0].resolve('a');
    expect(await a).toBe('a');
  });

  it.each(['', undefined, 5])('rejects invalid id %j', async (id) => {
    const { handler, processor } = controlled();
    await expect(processor.process(event(id as string))).rejects.toThrow(TypeError);
    expect(handler).not.toHaveBeenCalled();
  });
});
