import { describe, expect, it, vi } from 'vitest';
import { WebhookProcessor, type WebhookEvent } from '../src/index';

const event = (id: string): WebhookEvent => ({ id, type: 'invoice.paid', payload: {} });

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('WebhookProcessor', () => {
  it('runs the handler once for concurrent and later deliveries', async () => {
    const d = deferred<object>();
    const handler = vi.fn(() => d.promise);
    const p = new WebhookProcessor(handler);
    const first = p.process(event('a'));
    const second = p.process(event('a'));
    const result = {};
    d.resolve(result);
    expect(await first).toBe(result);
    expect(await second).toBe(result);
    expect(await p.process(event('a'))).toBe(result);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('fails all waiting deliveries with the same error, then retries a later one', async () => {
    const d = deferred<string>();
    const handler = vi.fn().mockReturnValueOnce(d.promise).mockResolvedValue('ok');
    const p = new WebhookProcessor<string>(handler);
    const all = Promise.allSettled([1, 2, 3].map(() => p.process(event('a'))));
    const error = new Error('boom');
    d.reject(error);
    for (const r of await all) {
      expect(r.status).toBe('rejected');
      expect((r as PromiseRejectedResult).reason).toBe(error);
    }
    expect(handler).toHaveBeenCalledTimes(1);
    await expect(p.process(event('a'))).resolves.toBe('ok');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('retries from within the failed delivery rejection handler', async () => {
    const handler = vi.fn().mockRejectedValueOnce(new Error('boom')).mockResolvedValue('ok');
    const p = new WebhookProcessor<string>(handler);
    await expect(p.process(event('a')).catch(() => p.process(event('a')))).resolves.toBe('ok');
  });

  it('treats a synchronous throw as a failure', async () => {
    const error = new Error('sync');
    const handler = vi
      .fn()
      .mockImplementationOnce(() => {
        throw error;
      })
      .mockResolvedValue('ok');
    const p = new WebhookProcessor<string>(handler);
    await expect(p.process(event('a'))).rejects.toBe(error);
    await expect(p.process(event('a'))).resolves.toBe('ok');
  });

  it('does not let different ids block each other', async () => {
    const p = new WebhookProcessor((e) =>
      e.id === 'slow' ? new Promise<string>(() => {}) : Promise.resolve(e.id),
    );
    void p.process(event('slow'));
    await expect(p.process(event('fast'))).resolves.toBe('fast');
  });

  it.each(['', undefined, 5])('rejects invalid id %j without calling the handler', async (id) => {
    const handler = vi.fn(async () => 'ok');
    const p = new WebhookProcessor(handler);
    await expect(p.process(event(id as string))).rejects.toThrow(TypeError);
    expect(handler).not.toHaveBeenCalled();
  });
});
