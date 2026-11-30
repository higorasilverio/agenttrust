import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

describe('createProcessor', () => {
  it('processes first, then reports duplicate, running handler once', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('tracks ids independently', async () => {
    const p = createProcessor(vi.fn());
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'b' })).toBe('processed');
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

  it('concurrent same-id calls run handler once; successful wait gives duplicate', async () => {
    let release!: () => void;
    const h = vi.fn(() => new Promise<void>((r) => (release = r)));
    const p = createProcessor(h);
    const a = p({ id: 'a' });
    const b = p({ id: 'a' });
    release();
    expect(await a).toBe('processed');
    expect(await b).toBe('duplicate');
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('concurrent duplicate never gets success when the in-flight handler fails', async () => {
    const err = new Error('boom');
    let fail!: (e: Error) => void;
    const h = vi.fn(() => new Promise<void>((_, rej) => (fail = rej)));
    const p = createProcessor(h);
    const a = p({ id: 'a' });
    const b = p({ id: 'a' });
    fail(err);
    await expect(a).rejects.toBe(err);
    await expect(b).rejects.toBe(err);
    h.mockImplementation(async () => {});
    expect(await p({ id: 'a' })).toBe('processed');
  });
});
