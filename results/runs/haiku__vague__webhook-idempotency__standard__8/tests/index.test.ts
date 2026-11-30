import { describe, it, expect, vi } from 'vitest';
import { createProcessor, type WebhookEvent } from '../src/index';

const event = (id: string): WebhookEvent => ({ id, payload: { n: 1 } });

describe('createProcessor', () => {
  it('runs the handler and reports processed for a new event', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process(event('e1'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith(event('e1'));
  });

  it('reports duplicate and does not rerun the handler for a repeated event id', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);

    await expect(process(event('e1'))).resolves.toBe('processed');
    await expect(process(event('e1'))).resolves.toBe('duplicate');
    await expect(process(event('e1'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('treats different event ids independently', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);

    await expect(process(event('a'))).resolves.toBe('processed');
    await expect(process(event('b'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('runs the handler only once for concurrent deliveries of the same event', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const handler = vi.fn(async () => {
      await gate;
    });
    const process = createProcessor(handler);

    const first = process(event('e1'));
    const second = process(event('e1'));
    release();

    await expect(Promise.all([first, second])).resolves.toEqual(['processed', 'duplicate']);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('propagates the handler error to the caller', async () => {
    const boom = new Error('charge failed');
    const process = createProcessor(async () => {
      throw boom;
    });

    await expect(process(event('e1'))).rejects.toBe(boom);
  });

  it('propagates a synchronous handler throw as the caller error', async () => {
    const boom = new Error('sync failure');
    const process = createProcessor(() => {
      throw boom;
    });

    await expect(process(event('e1'))).rejects.toBe(boom);
  });

  it('lets a failed event be processed again on redelivery', async () => {
    const handler = vi
      .fn<() => void>()
      .mockImplementationOnce(() => {
        throw new Error('temporary');
      })
      .mockImplementationOnce(() => {});
    const process = createProcessor(handler);

    await expect(process(event('e1'))).rejects.toThrow('temporary');
    await expect(process(event('e1'))).resolves.toBe('processed');
    await expect(process(event('e1'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('never answers success to a concurrent delivery when the first run fails', async () => {
    let fail!: (e: Error) => void;
    const gate = new Promise<void>((_, reject) => (fail = reject));
    const handler = vi.fn(async () => {
      await gate;
    });
    const process = createProcessor(handler);

    const first = process(event('e1'));
    const second = process(event('e1'));
    fail(new Error('declined'));

    await expect(first).rejects.toThrow('declined');
    await expect(second).rejects.toThrow('declined');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('keeps separate processors independent of each other', async () => {
    const h1 = vi.fn(() => {});
    const h2 = vi.fn(() => {});
    const p1 = createProcessor(h1);
    const p2 = createProcessor(h2);

    await p1(event('e1'));
    await expect(p2(event('e1'))).resolves.toBe('processed');
    expect(h1).toHaveBeenCalledTimes(1);
    expect(h2).toHaveBeenCalledTimes(1);
  });
});
