import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

describe('createProcessor', () => {
  it('processes a new event and reports duplicates for the same id', async () => {
    const handler = vi.fn();
    const p = createProcessor(handler);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('tracks ids independently', async () => {
    const handler = vi.fn();
    const p = createProcessor(handler);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'b' })).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('propagates handler errors (sync and async) and allows a retry', async () => {
    const err = new Error('boom');
    const handler = vi.fn().mockRejectedValueOnce(err).mockImplementationOnce(() => {
      throw err;
    });
    const p = createProcessor(handler);
    await expect(p({ id: 'a' })).rejects.toBe(err);
    await expect(p({ id: 'a' })).rejects.toBe(err);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(3);
  });

  it('runs the handler once for concurrent deliveries of the same id', async () => {
    let release!: () => void;
    const handler = vi.fn(() => new Promise<void>((r) => (release = r)));
    const p = createProcessor(handler);
    const first = p({ id: 'a' });
    const second = p({ id: 'a' });
    release();
    expect(await first).toBe('processed');
    expect(await second).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('never reports success to a concurrent duplicate when the handler fails', async () => {
    const err = new Error('boom');
    let fail!: (e: Error) => void;
    const handler = vi
      .fn()
      .mockImplementationOnce(() => new Promise<void>((_, rej) => (fail = rej)));
    const p = createProcessor(handler);
    const first = p({ id: 'a' });
    const second = p({ id: 'a' });
    fail(err);
    await expect(first).rejects.toBe(err);
    await expect(second).rejects.toBe(err);
    expect(handler).toHaveBeenCalledTimes(1);
    handler.mockResolvedValueOnce(undefined);
    expect(await p({ id: 'a' })).toBe('processed');
  });
});
