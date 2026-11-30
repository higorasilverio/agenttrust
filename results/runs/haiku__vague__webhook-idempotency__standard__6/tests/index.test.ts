import { describe, it, expect, vi } from 'vitest';
import { createProcessor, type WebhookEvent } from '../src/index';

const ev = (id: string): WebhookEvent => ({ id, payload: { id } });

describe('createProcessor', () => {
  it('runs the handler once and returns processed, then duplicate', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process(ev('a'))).resolves.toBe('processed');
    await expect(process(ev('a'))).resolves.toBe('duplicate');
    await expect(process(ev('a'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith(ev('a'));
  });

  it('treats different event ids independently', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);

    await expect(process(ev('a'))).resolves.toBe('processed');
    await expect(process(ev('b'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('accepts synchronous handlers', async () => {
    const handler = vi.fn(() => undefined);
    const process = createProcessor(handler);
    await expect(process(ev('s'))).resolves.toBe('processed');
  });

  it('rejects with the handler error and does not record the event', async () => {
    const err = new Error('boom');
    const handler = vi
      .fn<(e: WebhookEvent) => Promise<void>>()
      .mockRejectedValueOnce(err)
      .mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);

    await expect(process(ev('f'))).rejects.toBe(err);
    // Provider redelivers: must be processed for real this time.
    await expect(process(ev('f'))).resolves.toBe('processed');
    await expect(process(ev('f'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('propagates synchronous handler throws as rejections', async () => {
    const err = new Error('sync boom');
    const process = createProcessor(() => {
      throw err;
    });
    await expect(process(ev('x'))).rejects.toBe(err);
  });

  it('never reports success for an event whose handler failed, even when concurrent', async () => {
    const err = new Error('fail');
    let calls = 0;
    const process = createProcessor(async () => {
      calls++;
      await new Promise((r) => setTimeout(r, 10));
      throw err;
    });

    const results = await Promise.allSettled([
      process(ev('c')),
      process(ev('c')),
      process(ev('c')),
    ]);
    for (const r of results) {
      expect(r.status).toBe('rejected');
    }
    expect(calls).toBe(1);
  });

  it('runs the handler only once for concurrent duplicates that succeed', async () => {
    let calls = 0;
    const process = createProcessor(async () => {
      calls++;
      await new Promise((r) => setTimeout(r, 10));
    });

    const results = await Promise.all([
      process(ev('d')),
      process(ev('d')),
      process(ev('d')),
    ]);
    expect(calls).toBe(1);
    expect(results.filter((r) => r === 'processed')).toHaveLength(1);
    expect(results.filter((r) => r === 'duplicate')).toHaveLength(2);
  });
});
