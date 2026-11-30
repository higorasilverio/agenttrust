import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

describe('createProcessor', () => {
  it('runs the handler and returns processed for a new event', async () => {
    const handler = vi.fn();
    const process = createProcessor(handler);
    expect(await process({ id: 'a' })).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('returns duplicate without rerunning the handler after success', async () => {
    const handler = vi.fn();
    const process = createProcessor(handler);
    await process({ id: 'a' });
    expect(await process({ id: 'a' })).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('rejects with the handler error and allows a retry (async)', async () => {
    const err = new Error('boom');
    const handler = vi.fn().mockRejectedValueOnce(err).mockResolvedValue(undefined);
    const process = createProcessor(handler);
    await expect(process({ id: 'a' })).rejects.toBe(err);
    expect(await process({ id: 'a' })).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('rejects with the handler error for a synchronous throw and allows retry', async () => {
    const err = new Error('sync boom');
    const handler = vi
      .fn()
      .mockImplementationOnce(() => {
        throw err;
      })
      .mockImplementation(() => undefined);
    const process = createProcessor(handler);
    await expect(process({ id: 'a' })).rejects.toBe(err);
    expect(await process({ id: 'a' })).toBe('processed');
  });

  it('runs the handler once for concurrent calls with the same id', async () => {
    let release!: () => void;
    const handler = vi.fn(() => new Promise<void>((r) => (release = r)));
    const process = createProcessor(handler);
    const first = process({ id: 'a' });
    const second = process({ id: 'a' });
    release();
    expect(await first).toBe('processed');
    expect(await second).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('never reports success to a concurrent caller when the in-flight handler fails', async () => {
    const err = new Error('boom');
    let fail!: (e: Error) => void;
    const handler = vi
      .fn()
      .mockImplementationOnce(() => new Promise<void>((_, rej) => (fail = rej)))
      .mockResolvedValue(undefined);
    const process = createProcessor(handler);
    const first = process({ id: 'a' });
    const second = process({ id: 'a' });
    fail(err);
    await expect(first).rejects.toBe(err);
    // second must not get 'duplicate'; it takes over and processes the event
    expect(await second).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('tracks ids independently',async () => {
    const handler = vi.fn();
    const process = createProcessor(handler);
    await process({ id: 'a' });
    expect(await process({ id: 'b' })).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });
});
