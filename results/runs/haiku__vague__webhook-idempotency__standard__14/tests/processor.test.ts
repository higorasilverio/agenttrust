import { describe, it, expect, vi } from 'vitest';
import { createProcessor, type WebhookEvent } from '../src/index';

const ev = (id: string): WebhookEvent => ({ id, payload: { n: 1 } });

describe('createProcessor', () => {
  it('runs the handler and answers processed on first delivery', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process(ev('a'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith(ev('a'));
  });

  it('answers duplicate and does not rerun the handler for a repeated successful event', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);

    await process(ev('a'));
    await expect(process(ev('a'))).resolves.toBe('duplicate');
    await expect(process(ev('a'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('tracks event ids independently', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);

    await expect(process(ev('a'))).resolves.toBe('processed');
    await expect(process(ev('b'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('propagates the handler error and allows redelivery to succeed', async () => {
    const boom = new Error('db down');
    const handler = vi
      .fn<(e: WebhookEvent) => void>()
      .mockImplementationOnce(() => {
        throw boom;
      })
      .mockImplementation(() => {});
    const process = createProcessor(handler);

    await expect(process(ev('a'))).rejects.toBe(boom);
    await expect(process(ev('a'))).resolves.toBe('processed');
    await expect(process(ev('a'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('propagates async handler rejections and never reports success for them', async () => {
    const boom = new Error('async fail');
    const handler = vi.fn(async () => {
      throw boom;
    });
    const process = createProcessor(handler);

    await expect(process(ev('x'))).rejects.toBe(boom);
    await expect(process(ev('x'))).rejects.toBe(boom);
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('does not run the handler twice for concurrent deliveries of the same event', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const handler = vi.fn(async () => {
      await gate;
    });
    const process = createProcessor(handler);

    const first = process(ev('c'));
    const second = process(ev('c'));
    release();

    await expect(Promise.all([first, second])).resolves.toEqual(['processed', 'duplicate']);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('gives a concurrent duplicate the error when the in-flight attempt fails', async () => {
    const boom = new Error('fail mid-flight');
    let reject!: (e: unknown) => void;
    const gate = new Promise<void>((_, rej) => (reject = rej));
    const handler = vi
      .fn<(e: WebhookEvent) => Promise<void>>()
      .mockImplementationOnce(async () => {
        await gate;
      })
      .mockImplementation(async () => {});
    const process = createProcessor(handler);

    const first = process(ev('d'));
    const second = process(ev('d'));
    reject(boom);

    await expect(first).rejects.toBe(boom);
    await expect(second).rejects.toBe(boom);
    expect(handler).toHaveBeenCalledTimes(1);

    // After the failure, a fresh delivery runs the handler again.
    await expect(process(ev('d'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('treats a handler that throws synchronously as a failure', async () => {
    const boom = new Error('sync throw');
    const process = createProcessor(() => {
      throw boom;
    });

    await expect(process(ev('s'))).rejects.toBe(boom);
  });
});
