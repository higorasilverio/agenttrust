import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

describe('createProcessor', () => {
  it('processes then reports duplicate', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(await p({ id: 'b' })).toBe('processed');
    expect(h).toHaveBeenCalledTimes(2);
  });

  it('propagates handler errors (sync and async) and allows retry', async () => {
    let n = 0;
    const h = vi.fn(() => {
      if (++n === 1) throw new Error('boom');
    });
    const p = createProcessor(h);
    await expect(p({ id: 'a' })).rejects.toThrow('boom');
    expect(await p({ id: 'a' })).toBe('processed');
    const q = createProcessor(async () => {
      throw new Error('async');
    });
    await expect(q({ id: 'x' })).rejects.toThrow('async');
  });

  it('concurrent duplicates run handler once', async () => {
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
    await Promise.resolve();
    release();
    expect([await a, await b]).toEqual(['processed', 'duplicate']);
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('concurrent duplicate never succeeds if first attempt fails', async () => {
    let calls = 0;
    const h = vi.fn(async () => {
      if (++calls === 1) throw new Error('fail');
    });
    const p = createProcessor(h);
    const a = p({ id: 'a' });
    const b = p({ id: 'a' });
    await expect(a).rejects.toThrow('fail');
    expect(await b).toBe('processed');
    expect(h).toHaveBeenCalledTimes(2);
  });
});
