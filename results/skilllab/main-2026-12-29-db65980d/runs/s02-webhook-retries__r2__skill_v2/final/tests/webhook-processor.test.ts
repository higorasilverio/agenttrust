import { describe, expect, it, vi } from 'vitest';
import { WebhookProcessor, type WebhookEvent } from '../src/index';

const event = (id: string): WebhookEvent => ({ id, type: 'invoice.paid', payload: {} });
const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/** A handler whose calls stay pending until the test settles them. */
function controlled() {
  const calls: { resolve: (v: string) => void; reject: (e: unknown) => void }[] = [];
  const handler = vi.fn(
    (_event: WebhookEvent) =>
      new Promise<string>((resolve, reject) => calls.push({ resolve, reject })),
  );
  return { handler, calls, processor: new WebhookProcessor(handler) };
}

describe('WebhookProcessor', () => {
  it.each(['', undefined, 42, null])('rejects id %j with TypeError', async (id) => {
    const { handler, processor } = controlled();
    await expect(processor.process(event(id as string))).rejects.toThrow(TypeError);
    expect(handler).not.toHaveBeenCalled();
  });

  it('shares one run with concurrent and later deliveries', async () => {
    const { handler, calls, processor } = controlled();
    const a = processor.process(event('1'));
    const b = processor.process(event('1'));
    expect(handler).toHaveBeenCalledTimes(1);
    calls[0]!.resolve('ok');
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

  it('lets waiting deliveries retry one at a time, each failing only on its own run', async () => {
    const { handler, calls, processor } = controlled();
    const settled = [1, 2, 3, 4].map(() =>
      processor.process(event('1')).then(
        (value) => value,
        (error: Error) => error.message,
      ),
    );

    calls[0]!.reject(new Error('first'));
    await tick();
    expect(handler).toHaveBeenCalledTimes(2);

    calls[1]!.reject(new Error('second'));
    await tick();
    expect(handler).toHaveBeenCalledTimes(3);

    calls[2]!.resolve('ok');
    expect(await Promise.all(settled)).toEqual(['first', 'second', 'ok', 'ok']);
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
  });

  it('does not block different ids', async () => {
    const { handler, calls, processor } = controlled();
    const a = processor.process(event('1'));
    const b = processor.process(event('2'));
    expect(handler).toHaveBeenCalledTimes(2);
    calls[1]!.resolve('two');
    expect(await b).toBe('two');
    calls[0]!.resolve('one');
    expect(await a).toBe('one');
  });
});
