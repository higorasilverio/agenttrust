import { describe, expect, it, vi } from 'vitest';
import { WebhookProcessor, type WebhookEvent } from '../src/index';

const event = (id = 'evt_1'): WebhookEvent => ({ id, type: 'invoice.paid', payload: {} });

/** A handler whose calls stay pending until the test settles them. */
function controlled() {
  const calls: { resolve: (v: string) => void; reject: (e: Error) => void }[] = [];
  const handler = vi.fn(
    (_event: WebhookEvent) =>
      new Promise<string>((resolve, reject) => calls.push({ resolve, reject })),
  );
  return { calls, handler, processor: new WebhookProcessor(handler) };
}

const tick = () => new Promise((r) => setTimeout(r, 0));

describe('WebhookProcessor', () => {
  it.each(['', undefined, 42])('rejects the id %j without calling the handler', async (id) => {
    const { processor, handler } = controlled();
    const bad = { ...event(), id: id as string };
    await expect(processor.process(bad)).rejects.toThrow(TypeError);
    expect(handler).not.toHaveBeenCalled();
  });

  it('runs once for concurrent and later deliveries', async () => {
    const { processor, handler, calls } = controlled();
    const a = processor.process(event());
    const b = processor.process(event());
    calls[0].resolve('ok');
    expect(await Promise.all([a, b])).toEqual(['ok', 'ok']);
    expect(await processor.process(event())).toBe('ok');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('starts a fresh call for a delivery after a failure', async () => {
    const { processor, handler, calls } = controlled();
    const error = new Error('boom');
    const a = expect(processor.process(event())).rejects.toBe(error);
    calls[0].reject(error);
    await a;
    const b = processor.process(event());
    calls[1].resolve('ok');
    expect(await b).toBe('ok');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('lets waiters retry one at a time, each failing only with its own error', async () => {
    const { processor, handler, calls } = controlled();
    const errors = [new Error('first'), new Error('second')];
    const a = expect(processor.process(event())).rejects.toBe(errors[0]);
    const b = expect(processor.process(event())).rejects.toBe(errors[1]);
    const c = processor.process(event());
    const d = processor.process(event());

    calls[0].reject(errors[0]);
    await tick();
    expect(handler).toHaveBeenCalledTimes(2);
    const late = processor.process(event());
    expect(handler).toHaveBeenCalledTimes(2);

    calls[1].reject(errors[1]);
    await tick();
    expect(handler).toHaveBeenCalledTimes(3);

    calls[2].resolve('ok');
    await Promise.all([a, b]);
    expect(await Promise.all([c, d, late])).toEqual(['ok', 'ok', 'ok']);
    expect(handler).toHaveBeenCalledTimes(3);
  });

  it('treats a synchronous throw as a failure', async () => {
    const handler = vi.fn((): Promise<string> => {
      throw new Error('sync');
    });
    const processor = new WebhookProcessor(handler);
    await expect(processor.process(event())).rejects.toThrow('sync');
    await expect(processor.process(event())).rejects.toThrow('sync');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('does not block different ids', async () => {
    const { processor, handler, calls } = controlled();
    const a = processor.process(event('a'));
    const b = processor.process(event('b'));
    expect(handler).toHaveBeenCalledTimes(2);
    calls[1].resolve('B');
    expect(await b).toBe('B');
    calls[0].resolve('A');
    expect(await a).toBe('A');
  });
});
