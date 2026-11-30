import { describe, it, expect, vi } from 'vitest';
import { createProcessor, type WebhookEvent } from '../src/index';

const evt = (id: string): WebhookEvent => ({ id, payload: { id } });

describe('createProcessor', () => {
  it('runs the handler once and returns processed for a new event', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process(evt('a'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith(evt('a'));
  });

  it('returns duplicate and does not rerun the handler for a repeated event', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);

    await process(evt('a'));
    await expect(process(evt('a'))).resolves.toBe('duplicate');
    await expect(process(evt('a'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('treats different event ids independently', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);

    await expect(process(evt('a'))).resolves.toBe('processed');
    await expect(process(evt('b'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('rethrows the handler error for an async failure', async () => {
    const boom = new Error('boom');
    const process = createProcessor(async () => {
      throw boom;
    });

    await expect(process(evt('a'))).rejects.toBe(boom);
  });

  it('rethrows the handler error for a synchronous throw', async () => {
    const boom = new Error('sync boom');
    const process = createProcessor(() => {
      throw boom;
    });

    await expect(process(evt('a'))).rejects.toBe(boom);
  });

  it('reruns the handler when a redelivery follows a failure', async () => {
    let attempts = 0;
    const handler = vi.fn(async () => {
      attempts++;
      if (attempts === 1) throw new Error('transient');
    });
    const process = createProcessor(handler);

    await expect(process(evt('a'))).rejects.toThrow('transient');
    await expect(process(evt('a'))).resolves.toBe('processed');
    await expect(process(evt('a'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('never returns success for an event whose handler failed, even when concurrent', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const handler = vi.fn(async () => {
      await gate;
      throw new Error('fail');
    });
    const process = createProcessor(handler);

    const first = process(evt('a'));
    const second = process(evt('a'));
    release();

    await expect(first).rejects.toThrow('fail');
    await expect(second).rejects.toThrow('fail');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('runs the handler only once for concurrent deliveries that succeed', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const handler = vi.fn(async () => {
      await gate;
    });
    const process = createProcessor(handler);

    const results = Promise.all([process(evt('a')), process(evt('a')), process(evt('a'))]);
    release();

    const outcomes = await results;
    expect(outcomes.filter((o) => o === 'processed')).toHaveLength(1);
    expect(outcomes.filter((o) => o === 'duplicate')).toHaveLength(2);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('keeps separate processors independent', async () => {
    const h1 = vi.fn(() => {});
    const h2 = vi.fn(() => {});
    const p1 = createProcessor(h1);
    const p2 = createProcessor(h2);

    await p1(evt('a'));
    await expect(p2(evt('a'))).resolves.toBe('processed');
    expect(h1).toHaveBeenCalledTimes(1);
    expect(h2).toHaveBeenCalledTimes(1);
  });
});
