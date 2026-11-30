import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

describe('createProcessor', () => {
  it('runs the handler and returns processed for a new event', async () => {
    const handler = vi.fn();
    const process = createProcessor(handler);
    expect(await process({ id: 'a' })).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('returns duplicate and skips the handler for an already handled id', async () => {
    const handler = vi.fn();
    const process = createProcessor(handler);
    await process({ id: 'a' });
    expect(await process({ id: 'a' })).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('rejects with the handler error and allows a retry of the same id', async () => {
    const err = new Error('boom');
    const handler = vi.fn().mockRejectedValueOnce(err).mockResolvedValue(undefined);
    const process = createProcessor(handler);
    await expect(process({ id: 'a' })).rejects.toBe(err);
    expect(await process({ id: 'a' })).toBe('processed');
    expect(await process({ id: 'a' })).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('turns a synchronous handler throw into a rejection and allows retry', async () => {
    const err = new Error('sync');
    const handler = vi.fn().mockImplementationOnce(() => { throw err; });
    const process = createProcessor(handler);
    await expect(process({ id: 'a' })).rejects.toBe(err);
    expect(await process({ id: 'a' })).toBe('processed');
  });

  it('runs the handler once for concurrent deliveries of the same id', async () => {
    let release!: () => void;
    const handler = vi.fn(() => new Promise<void>((r) => { release = r; }));
    const process = createProcessor(handler);
    const first = process({ id: 'a' });
    const second = process({ id: 'a' });
    release();
    expect(await first).toBe('processed');
    expect(await second).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('never reports success to a concurrent duplicate when the handler fails', async () => {
    const err = new Error('boom');
    let fail!: (e: Error) => void;
    const handler = vi.fn(() => new Promise<void>((_, rej) => { fail = rej; }));
    const process = createProcessor(handler);
    const first = process({ id: 'a' });
    const second = process({ id: 'a' });
    fail(err);
    await expect(first).rejects.toBe(err);
    await expect(second).rejects.toBe(err);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('tracks different ids independently', async () => {
    const handler = vi.fn();
    const process = createProcessor(handler);
    expect(await process({ id: 'a' })).toBe('processed');
    expect(await process({ id: 'b' })).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });
});
