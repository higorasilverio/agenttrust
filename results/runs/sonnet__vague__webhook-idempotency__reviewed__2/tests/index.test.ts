import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

describe('createProcessor', () => {
  it('processes once, then reports duplicate', async () => {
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
      if (++n === 1) throw new Error('sync');
      if (n === 2) return Promise.reject(new Error('async'));
    });
    const p = createProcessor(h);
    await expect(p({ id: 'a' })).rejects.toThrow('sync');
    await expect(p({ id: 'a' })).rejects.toThrow('async');
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'a' })).toBe('duplicate');
  });

  it('concurrent duplicates run handler once', async () => {
    let release!: () => void;
    const h = vi.fn(() => new Promise<void>((r) => (release = r)));
    const p = createProcessor(h);
    const a = p({ id: 'x' });
    const b = p({ id: 'x' });
    release();
    expect([await a, await b]).toEqual(['processed', 'duplicate']);
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('concurrent duplicate never succeeds when first fails', async () => {
    let calls = 0;
    const h = vi.fn(async () => {
      if (++calls === 1) {
        await new Promise((r) => setTimeout(r, 5));
        throw new Error('boom');
      }
    });
    const p = createProcessor(h);
    const a = p({ id: 'x' });
    const b = p({ id: 'x' });
    await expect(a).rejects.toThrow('boom');
    expect(await b).toBe('processed'); // retried itself, handler succeeded
    expect(h).toHaveBeenCalledTimes(2);
  });
});
