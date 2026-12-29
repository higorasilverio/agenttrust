import { describe, expect, it, vi } from 'vitest';
import { WebhookProcessor, type WebhookEvent } from '../src/index';

const event = (id: string): WebhookEvent => ({ id, type: 'invoice.paid', payload: null });

describe('WebhookProcessor', () => {
  it('shares one call between concurrent deliveries and keeps the result', async () => {
    const handler = vi.fn(async () => 'receipt');
    const processor = new WebhookProcessor(handler);

    const both = Promise.all([processor.process(event('a')), processor.process(event('a'))]);

    await expect(both).resolves.toEqual(['receipt', 'receipt']);
    await expect(processor.process(event('a'))).resolves.toBe('receipt');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('keeps an undefined result', async () => {
    const handler = vi.fn(async () => undefined);
    const processor = new WebhookProcessor(handler);

    await processor.process(event('a'));
    await processor.process(event('a'));

    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('fails all waiting deliveries with the same error, then retries a later one', async () => {
    const error = new Error('boom');
    const handler = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(error)
      .mockResolvedValue('ok');
    const processor = new WebhookProcessor(handler);

    const outcomes = await Promise.allSettled([
      processor.process(event('a')),
      processor.process(event('a')),
      processor.process(event('a')),
    ]);

    expect(outcomes).toEqual(Array(3).fill({ status: 'rejected', reason: error }));
    expect(handler).toHaveBeenCalledTimes(1);
    await expect(processor.process(event('a'))).resolves.toBe('ok');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('allows a retry from within the failure handler', async () => {
    const handler = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValue('ok');
    const processor = new WebhookProcessor(handler);

    const retried = processor.process(event('a')).catch(() => processor.process(event('a')));

    await expect(retried).resolves.toBe('ok');
  });

  it('treats a synchronous throw as a failure', async () => {
    const handler = vi
      .fn<() => Promise<string>>()
      .mockImplementationOnce(() => {
        throw new Error('sync');
      })
      .mockResolvedValue('ok');
    const processor = new WebhookProcessor(handler);

    await expect(processor.process(event('a'))).rejects.toThrow('sync');
    await expect(processor.process(event('a'))).resolves.toBe('ok');
  });

  it('does not let one id block another', async () => {
    const processor = new WebhookProcessor((e) =>
      e.id === 'slow' ? new Promise<string>(() => {}) : Promise.resolve(e.id),
    );

    void processor.process(event('slow'));

    await expect(processor.process(event('fast'))).resolves.toBe('fast');
  });

  it.each(['', undefined, 5])('rejects id %j without calling the handler', async (id) => {
    const handler = vi.fn(async () => 'ok');
    const processor = new WebhookProcessor(handler);

    await expect(processor.process(event(id as string))).rejects.toBeInstanceOf(TypeError);
    expect(handler).not.toHaveBeenCalled();
  });
});
