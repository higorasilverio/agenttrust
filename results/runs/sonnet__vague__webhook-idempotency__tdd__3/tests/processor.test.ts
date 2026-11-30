import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

describe('createProcessor', () => {
  it('processes a new event', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('rejects with the handler error (sync or async) and allows retry', async () => {
    const err = new Error('boom');
    const h = vi.fn().mockRejectedValueOnce(err).mockImplementationOnce(() => {
      throw err;
    });
    const p = createProcessor(h);
    await expect(p({ id: 'a' })).rejects.toBe(err);
    await expect(p({ id: 'a' })).rejects.toBe(err);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(h).toHaveBeenCalledTimes(3);
  });

  it('runs the handler once for concurrent deliveries of the same id', async () => {
    let release!: () => void;
    const h = vi.fn(() => new Promise<void>((r) => (release = r)));
    const p = createProcessor(h);
    const first = p({ id: 'a' });
    const second = p({ id: 'a' });
    release();
    expect([await first, await second]).toEqual(['processed', 'duplicate']);
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('never reports success to a concurrent duplicate when the handler fails', async () => {
    let fail!: (e: Error) => void;
    const h = vi
      .fn<(e: { id: string }) => Promise<void>>()
      .mockImplementationOnce(() => new Promise<void>((_, rej) => (fail = rej)));
    const p = createProcessor(h);
    const first = p({ id: 'a' });
    const second = p({ id: 'a' });
    const err = new Error('boom');
    fail(err);
    await expect(first).rejects.toBe(err);
    await expect(second).rejects.toBe(err);
    expect(await p({ id: 'a' })).toBe('processed');
  });

  it('returns duplicate for an already handled event without rerunning', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    await p({ id: 'a' });
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(h).toHaveBeenCalledTimes(1);
    expect(await p({ id: 'b' })).toBe('processed');
  });
});
