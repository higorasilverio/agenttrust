import { describe, it, expect, vi } from 'vitest';
import { createProcessor, type WebhookEvent } from '../src/index';

const evt = (id: string): WebhookEvent => ({ id, payload: { n: 1 } });

describe('createProcessor', () => {
  it('runs the handler once for a new event and returns processed', async () => {
    const handler = vi.fn(async () => {});
    const process = createProcessor(handler);

    await expect(process(evt('a'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith(evt('a'));
  });

  it('returns duplicate and does not rerun the handler for an already handled event', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);

    await process(evt('a'));
    await expect(process(evt('a'))).resolves.toBe('duplicate');
    await expect(process(evt('a'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('tracks event ids independently', async () => {
    const handler = vi.fn(() => {});
    const process = createProcessor(handler);

    await expect(process(evt('a'))).resolves.toBe('processed');
    await expect(process(evt('b'))).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('passes the handler error to the caller when the handler rejects', async () => {
    const err = new Error('boom');
    const process = createProcessor(async () => {
      throw err;
    });

    await expect(process(evt('a'))).rejects.toBe(err);
  });

  it('passes the error when a sync handler throws', async () => {
    const err = new Error('sync boom');
    const process = createProcessor(() => {
      throw err;
    });

    await expect(process(evt('a'))).rejects.toBe(err);
  });

  it('does not mark a failed event as handled, so a redelivery is processed', async () => {
    const handler = vi
      .fn<(e: WebhookEvent) => void>()
      .mockImplementationOnce(() => {
        throw new Error('fail once');
      })
      .mockImplementation(() => {});
    const process = createProcessor(handler);

    await expect(process(evt('a'))).rejects.toThrow('fail once');
    await expect(process(evt('a'))).resolves.toBe('processed');
    await expect(process(evt('a'))).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('never answers success for an event whose handler failed, even with concurrent calls', async () => {
    let calls = 0;
    const process = createProcessor(async () => {
      calls++;
      await new Promise((r) => setTimeout(r, 10));
      if (calls === 1) throw new Error('first fails');
    });

    const results = await Promise.allSettled([
      process(evt('a')),
      process(evt('a')),
    ]);

    expect(results[0].status).toBe('rejected');
    // The second concurrent call retries the handler, which succeeds.
    expect(results[1]).toEqual({ status: 'fulfilled', value: 'processed' });
    expect(calls).toBe(2);
  });

  it('runs the handler only once for concurrent deliveries of a successful event', async () => {
    const handler = vi.fn(async () => {
      await new Promise((r) => setTimeout(r, 10));
    });
    const process = createProcessor(handler);

    const results = await Promise.all([
      process(evt('a')),
      process(evt('a')),
      process(evt('a')),
    ]);

    expect(handler).toHaveBeenCalledTimes(1);
    expect(results.filter((r) => r === 'processed')).toHaveLength(1);
    expect(results.filter((r) => r === 'duplicate')).toHaveLength(2);
  });
});
