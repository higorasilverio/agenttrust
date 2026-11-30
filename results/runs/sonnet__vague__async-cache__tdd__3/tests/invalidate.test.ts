import { describe, it, expect, vi } from 'vitest';
import { createCache } from '../src/index';
import { deferred } from './helpers';

describe('invalidate', () => {
  it('forces a reload of a cached value', async () => {
    let v = 1;
    const c = createCache(async () => v, { ttlMs: 100, now: () => 0 });
    expect(await c.get('a')).toBe(1);
    v = 2;
    c.invalidate('a');
    expect(await c.get('a')).toBe(2);
  });

  it('does not affect other keys', async () => {
    const loader = vi.fn(async (k: string) => k);
    const c = createCache(loader, { ttlMs: 100, now: () => 0 });
    await c.get('a');
    await c.get('b');
    c.invalidate('a');
    await c.get('b');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('does not let a get after invalidate join an older in-flight load', async () => {
    const old = deferred<string>();
    const loader = vi
      .fn<(k: string) => Promise<string>>()
      .mockReturnValueOnce(old.promise)
      .mockResolvedValue('new');
    const c = createCache(loader, { ttlMs: 100, now: () => 0 });
    const p1 = c.get('a');
    c.invalidate('a');
    expect(await c.get('a')).toBe('new');
    old.resolve('old');
    await p1;
    expect(await c.get('a')).toBe('new');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('does not cache a stale in-flight result after invalidate', async () => {
    const old = deferred<string>();
    const loader = vi
      .fn<(k: string) => Promise<string>>()
      .mockReturnValueOnce(old.promise)
      .mockResolvedValue('new');
    const c = createCache(loader, { ttlMs: 100, now: () => 0 });
    const p1 = c.get('a');
    c.invalidate('a');
    old.resolve('old');
    await p1;
    expect(await c.get('a')).toBe('new');
  });

  it('a stale failure does not remove a newer in-flight load', async () => {
    const old = deferred<string>();
    const fresh = deferred<string>();
    const loader = vi
      .fn<(k: string) => Promise<string>>()
      .mockReturnValueOnce(old.promise)
      .mockReturnValueOnce(fresh.promise)
      .mockResolvedValue('third');
    const c = createCache(loader, { ttlMs: 100, now: () => 0 });
    const p1 = c.get('a');
    c.invalidate('a');
    const p2 = c.get('a');
    old.reject(new Error('stale'));
    await expect(p1).rejects.toThrow('stale');
    const p3 = c.get('a'); // should join p2's load
    fresh.resolve('fresh');
    expect(await p2).toBe('fresh');
    expect(await p3).toBe('fresh');
    expect(loader).toHaveBeenCalledTimes(2);
  });
});
