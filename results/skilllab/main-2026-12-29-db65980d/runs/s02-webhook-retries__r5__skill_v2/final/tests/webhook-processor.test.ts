import { describe, expect, it, vi } from 'vitest';
import { WebhookProcessor, type WebhookEvent } from '../src/index';

const event = (id: string): WebhookEvent => ({ id, type: 'invoice.paid', payload: {} });
const tick = () => new Promise((r) => setTimeout(r, 0));

/** A processor whose handler calls are settled by hand, in call order. */
function setup() {
  const calls: { resolve: (v: string) => void; reject: (e: Error) => void }[] = [];
  const handler = vi.fn(
    () => new Promise<string>((resolve, reject) => calls.push({ resolve, reject })),
  );
  return { calls, handler, processor: new WebhookProcessor(handler) };
}

describe('WebhookProcessor', () => {
  it('shares one successful run and keeps its result', async () => {
    const { calls, handler, processor } = setup();
    const a = processor.process(event('1'));
    const b = processor.process(event('1'));
    await tick();
    expect(handler).toHaveBeenCalledTimes(1);
    calls[0].resolve('ok');
    expect(await Promise.all([a, b])).toEqual(['ok', 'ok']);
    expect(await processor.process(event('1'))).toBe('ok');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('keeps an undefined result', async () => {
    const handler = vi.fn(async () => undefined);
    const processor = new WebhookProcessor(handler);
    await processor.process(event('1'));
    await processor.process(event('1'));
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('lets waiters take over one at a time, each failing only with its own error', async () => {
    const { calls, handler, processor } = setup();
    const settled = [1, 2, 3, 4].map(() =>
      processor.process(event('1')).then(
        (v) => v,
        (e: Error) => e,
      ),
    );
    const first = new Error('first');
    const second = new Error('second');
    await tick();
    expect(handler).toHaveBeenCalledTimes(1);
    calls[0].reject(first);
    await tick();
    expect(handler).toHaveBeenCalledTimes(2);
    calls[1].reject(second);
    await tick();
    expect(handler).toHaveBeenCalledTimes(3);
    calls[2].resolve('ok');
    expect(await Promise.all(settled)).toEqual([first, second, 'ok', 'ok']);
    expect(handler).toHaveBeenCalledTimes(3);
  });

  it('starts a fresh run after a failure, also for a synchronous throw', async () => {
    const handler = vi.fn(async () => 'ok');
    const error = new Error('boom');
    handler.mockImplementationOnce(() => {
      throw error;
    });
    const processor = new WebhookProcessor(handler);
    await expect(processor.process(event('1'))).rejects.toBe(error);
    await expect(processor.process(event('1'))).resolves.toBe('ok');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('does not let different ids block each other', async () => {
    const { calls, handler, processor } = setup();
    void processor.process(event('1'));
    const b = processor.process(event('2'));
    await tick();
    expect(handler).toHaveBeenCalledTimes(2);
    calls[1].resolve('two');
    expect(await b).toBe('two');
  });

  it.each(['', 5, undefined])('rejects the invalid id %j', async (id) => {
    const { handler, processor } = setup();
    await expect(processor.process(event(id as string))).rejects.toThrow(TypeError);
    expect(handler).not.toHaveBeenCalled();
  });
});
