import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

describe('createProcessor', () => {
  it('processes once, then reports duplicate', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('handles different ids independently', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    await p({ id: 'a' });
    expect(await p({ id: 'b' })).toBe('processed');
    expect(h).toHaveBeenCalledTimes(2);
  });

  it('propagates sync and async errors and allows retry', async () => {
    let n = 0;
    const h = vi.fn(async () => {
      if (n++ < 1) throw new Error('boom');
    });
    const p = createProcessor(h);
    await expect(p({ id: 'a' })).rejects.toThrow('boom');
    expect(await p({ id: 'a' })).toBe('processed');
    const p2 = createProcessor(() => {
      throw new Error('sync');
    });
    await expect(p2({ id: 'x' })).rejects.toThrow('sync');
  });

  it('concurrent duplicate runs handler once and waits for the result', async () => {
    let release!: () => void;
    const h = vi.fn(
      () =>
        new Promise<void>((r) => {
          release = r;
        }),
    );
    const p = createProcessor(h);
    const a = p({ id: 'a' });
    const b = p({ id: 'a' });
    release();
    expect(await a).toBe('processed');
    expect(await b).toBe('duplicate');
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('concurrent duplicate never gets success when handler fails', async () => {
    let fail!: (e: Error) => void;
    const h = vi.fn(
      () =>
        new Promise<void>((_, rej) => {
          fail = rej;
        }),
    );
    const p = createProcessor(h);
    const a = p({ id: 'a' });
    const b = p({ id: 'a' });
    fail(new Error('nope'));
    await expect(a).rejects.toThrow('nope');
    await expect(b).rejects.toThrow('nope');
    expect(h).toHaveBeenCalledTimes(1);
  });
});
