import { describe, it, expect, vi } from 'vitest';
import { createCache } from '../src/index';

const deferred = <T>() => {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((a, b) => {
    resolve = a;
    reject = b;
  });
  return { promise, resolve, reject };
};

describe('createCache', () => {
  it('caches within ttl and reloads after', async () => {
    let t = 0;
    const loader = vi.fn(async (k: string) => k + t);
    const c = createCache(loader, { ttlMs: 100, now: () => t });
    expect(await c.get('a')).toBe('a0');
    t = 99;
    expect(await c.get('a')).toBe('a0');
    t = 100;
    expect(await c.get('a')).toBe('a100');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('dedupes concurrent calls', async () => {
    const d = deferred<number>();
    const loader = vi.fn(() => d.promise);
    const c = createCache(loader, { ttlMs: 100 });
    const ps = [c.get('a'), c.get('a'), c.get('a')];
    d.resolve(7);
    expect(await Promise.all(ps)).toEqual([7, 7, 7]);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('separates keys', async () => {
    const loader = vi.fn(async (k: string) => k);
    const c = createCache(loader, { ttlMs: 100 });
    await c.get('a');
    await c.get('b');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('does not cache failures', async () => {
    const loader = vi
      .fn<(k: string) => Promise<number>>()
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce(1);
    const c = createCache(loader, { ttlMs: 100 });
    const ps = [c.get('a'), c.get('a')];
    await expect(ps[0]).rejects.toThrow('boom');
    await expect(ps[1]).rejects.toThrow('boom');
    expect(await c.get('a')).toBe(1);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('handles synchronous loader throws', async () => {
    const loader = vi.fn((): Promise<number> => {
      throw new Error('sync');
    });
    const c = createCache(loader, { ttlMs: 100 });
    await expect(c.get('a')).rejects.toThrow('sync');
    await expect(c.get('a')).rejects.toThrow('sync');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('invalidate forces reload', async () => {
    let n = 0;
    const c = createCache(async () => ++n, { ttlMs: 1000 });
    expect(await c.get('a')).toBe(1);
    c.invalidate('a');
    expect(await c.get('a')).toBe(2);
  });

  it('invalidate during in-flight load: stale value is not cached or shared', async () => {
    const ds = [deferred<string>(), deferred<string>()];
    let i = 0;
    const loader = vi.fn(() => ds[i++].promise);
    const c = createCache(loader, { ttlMs: 1000 });
    const old = c.get('a');
    c.invalidate('a');
    const fresh = c.get('a');
    expect(loader).toHaveBeenCalledTimes(2);
    ds[1].resolve('new');
    expect(await fresh).toBe('new');
    ds[0].resolve('old');
    await old;
    expect(await c.get('a')).toBe('new');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('stale failure after invalidate does not evict the new entry', async () => {
    const ds = [deferred<string>(), deferred<string>()];
    let i = 0;
    const loader = vi.fn(() => ds[i++].promise);
    const c = createCache(loader, { ttlMs: 1000 });
    const old = c.get('a');
    c.invalidate('a');
    const fresh = c.get('a');
    ds[0].reject(new Error('x'));
    await expect(old).rejects.toThrow('x');
    const again = c.get('a');
    expect(loader).toHaveBeenCalledTimes(2);
    ds[1].resolve('ok');
    expect(await fresh).toBe('ok');
    expect(await again).toBe('ok');
  });

  it('throws RangeError on invalid options', () => {
    const l = async () => 1;
    for (const ttlMs of [-1, NaN, Infinity, '5' as any, undefined as any]) {
      expect(() => createCache(l, { ttlMs })).toThrow(RangeError);
    }
    expect(() => createCache(l, { ttlMs: 1, now: 5 as any })).toThrow(RangeError);
  });
});
