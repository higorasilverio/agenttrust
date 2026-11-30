import { describe, it, expect, vi } from 'vitest';
import { createProcessor, type WebhookEvent } from '../src/index';

const ev = (id: string): WebhookEvent => ({ id, payload: { id } });

describe('createProcessor', () => {
  it('runs the handler once and reports processed, then duplicate', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    expect(await process(ev('a'))).toBe('processed');
    expect(await process(ev('a'))).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('tracks event ids independently', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);

    expect(await process(ev('a'))).toBe('processed');
    expect(await process(ev('b'))).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('passes the event to the handler', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);
    const event = { id: 'x', payload: { amount: 10 } };

    await process(event);
    expect(handler).toHaveBeenCalledWith(event);
  });

  it('supports synchronous handlers', async () => {
    const process = createProcessor(() => undefined);
    expect(await process(ev('s'))).toBe('processed');
    expect(await process(ev('s'))).toBe('duplicate');
  });

  it('rethrows the handler error to the caller', async () => {
    const boom = new Error('boom');
    const process = createProcessor(async () => {
      throw boom;
    });

    await expect(process(ev('f'))).rejects.toBe(boom);
  });

  it('retries an event whose handler failed, and runs it again', async () => {
    const boom = new Error('temporary');
    const handler = vi
      .fn<(e: WebhookEvent) => Promise<void>>()
      .mockRejectedValueOnce(boom)
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process(ev('r'))).rejects.toBe(boom);
    expect(await process(ev('r'))).toBe('processed');
    expect(await process(ev('r'))).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('never reports success for an event whose handler failed (concurrent calls)', async () => {
    const boom = new Error('fail');
    let reject!: (e: unknown) => void;
    const handler = vi.fn(
      () =>
        new Promise<void>((_, rej) => {
          reject = rej;
        }),
    );
    const process = createProcessor(handler);

    const first = process(ev('c'));
    const second = process(ev('c'));
    reject(boom);

    await expect(first).rejects.toBe(boom);
    await expect(second).rejects.toBe(boom);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('reports duplicate to a concurrent caller when the handler succeeds', async () => {
    let resolve!: () => void;
    const handler = vi.fn(
      () =>
        new Promise<void>((res) => {
          resolve = res;
        }),
    );
    const process = createProcessor(handler);

    const first = process(ev('p'));
    const second = process(ev('p'));
    resolve();

    expect(await first).toBe('processed');
    expect(await second).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });
});
