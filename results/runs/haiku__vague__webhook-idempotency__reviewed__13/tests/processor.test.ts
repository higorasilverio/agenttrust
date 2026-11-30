import { describe, it, expect, vi } from 'vitest';
import { createProcessor, type WebhookEvent } from '../src/index';

const ev = (id: string): WebhookEvent => ({ id, payload: { id } });

describe('createProcessor', () => {
  it('runs the handler once for a new event and returns processed', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process(ev('a'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith(ev('a'));
  });

  it('returns duplicate and does not rerun the handler for an already handled event', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);

    await process(ev('a'));
    await expect(process(ev('a'))).resolves.toBe('duplicate');
    await expect(process(ev('a'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('treats different event ids independently', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);

    await expect(process(ev('a'))).resolves.toBe('processed');
    await expect(process(ev('b'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('propagates the handler error and does not mark the event as handled', async () => {
    const boom = new Error('boom');
    const handler = vi.fn()
      .mockRejectedValueOnce(boom)
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process(ev('a'))).rejects.toBe(boom);
    // Provider redelivers: must be processed for real this time.
    await expect(process(ev('a'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
    await expect(process(ev('a'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('propagates synchronous handler throws', async () => {
    const boom = new Error('sync boom');
    const process = createProcessor(() => {
      throw boom;
    });

    await expect(process(ev('a'))).rejects.toBe(boom);
  });

  it('never answers success to a concurrent duplicate when the first run fails', async () => {
    let fail!: (e: Error) => void;
    const boom = new Error('late failure');
    const handler = vi.fn(
      () => new Promise<void>((_, reject) => {
        fail = reject;
      }),
    );
    const process = createProcessor(handler);

    const first = process(ev('a'));
    const second = process(ev('a'));
    await new Promise((r) => setTimeout(r, 0)); // let the handler start
    fail(boom);

    await expect(first).rejects.toBe(boom);
    await expect(second).rejects.toBe(boom);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('answers a concurrent duplicate as duplicate when the first run succeeds, running the handler once', async () => {
    let finish!: () => void;
    const handler = vi.fn(
      () => new Promise<void>((resolve) => {
        finish = resolve;
      }),
    );
    const process = createProcessor(handler);

    const first = process(ev('a'));
    const second = process(ev('a'));
    await new Promise((r) => setTimeout(r, 0)); // let the handler start
    finish();

    await expect(first).resolves.toBe('processed');
    await expect(second).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('keeps separate processors independent of each other', async () => {
    const h1 = vi.fn(() => {});
    const h2 = vi.fn(() => {});
    const p1 = createProcessor(h1);
    const p2 = createProcessor(h2);

    await p1(ev('a'));
    await expect(p2(ev('a'))).resolves.toBe('processed');
    expect(h1).toHaveBeenCalledTimes(1);
    expect(h2).toHaveBeenCalledTimes(1);
  });
});
