import { describe, it, expect, vi } from 'vitest';
import { createCache } from '../src/index';

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((a, b) => {
    resolve = a;
    reject = b;
  });
  return { promise, resolve, reject };
}

describe('createCache', () => {
  it('caches within ttl and reloads after', async () => {
    let t = 0;
    const loader = vi.fn(async (k: string) => `${k}:${t}`);
    const c = createCache(loader, { ttlMs: 100, now: () => t });
    expect(await c.get('a')).toBe('a:0');
    t = 99;
    expect(await c.get('a')).toBe('a:0');
    t = 100;
    expect(await c.get('a')).toBe('a:100');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('dedupes concurrent calls', async () => {
    const d = deferred<number>();
    const loader = vi.fn(() => d.promise);
    const c = createCache(loader, { ttlMs: 100 });
    const ps = [c.get('a'), c.get('a'), c.get('a')];
    d.resolve(1);
    expect(await Promise.all(ps)).toEqual([1, 1, 1]);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('keeps keys separate', async () => {
    const loader = vi.fn(async (k: string) => k);
    const c = createCache(loader, { ttlMs: 100 });
    expect(await c.get('a')).toBe('a');
    expect(await c.get('b')).toBe('b');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('does not cache failures', async () => {
    const loader = vi
      .fn<(k: string) => Promise<number>>()
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce(2);
    const c = createCache(loader, { ttlMs: 100 });
    await expect(c.get('a')).rejects.toThrow('boom');
    expect(await c.get('a')).toBe(2);
  });

  it('shares failure among concurrent callers', async () => {
    const d = deferred<number>();
    const loader = vi.fn(() => d.promise);
    const c = createCache(loader, { ttlMs: 100 });
    const ps = [c.get('a'), c.get('a')];
    d.reject(new Error('x'));
    await expect(ps[0]).rejects.toThrow('x');
    await expect(ps[1]).rejects.toThrow('x');
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('handles synchronous loader throw', async () => {
    const loader = vi.fn((): Promise<number> => {
      throw new Error('sync');
    });
    const c = createCache(loader, { ttlMs: 100 });
    await expect(c.get('a')).rejects.toThrow('sync');
  });

  it('invalidate forces reload', async () => {
    let v = 1;
    const c = createCache(async () => v, { ttlMs: 100 });
    expect(await c.get('a')).toBe(1);
    v = 2;
    c.invalidate('a');
    expect(await c.get('a')).toBe(2);
  });

  it('invalidate during in-flight load: no stale value afterwards', async () => {
    const d1 = deferred<number>();
    const d2 = deferred<number>();
    const loader = vi
      .fn<(k: string) => Promise<number>>()
      .mockReturnValueOnce(d1.promise)
      .mockReturnValueOnce(d2.promise);
    const c = createCache(loader, { ttlMs: 1000 });
    const old = c.get('a');
    c.invalidate('a');
    const fresh = c.get('a');
    expect(loader).toHaveBeenCalledTimes(2);
    d2.resolve(2);
    expect(await fresh).toBe(2);
    d1.resolve(1); // stale load finishes late
    expect(await old).toBe(1);
    expect(await c.get('a')).toBe(2);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('stale in-flight result is not cached after invalidate', async () => {
    const d1 = deferred<number>();
    const loader = vi
      .fn<(k: string) => Promise<number>>()
      .mockReturnValueOnce(d1.promise)
      .mockResolvedValueOnce(2);
    const c = createCache(loader, { ttlMs: 1000 });
    const old = c.get('a');
    c.invalidate('a');
    d1.resolve(1);
    await old;
    expect(await c.get('a')).toBe(2);
  });

  it('rejects invalid options with RangeError', () => {
    const l = async () => 1;
    for (const ttlMs of [-1, NaN, Infinity, '5' as any, undefined as any]) {
      expect(() => createCache(l, { ttlMs })).toThrow(RangeError);
    }
    expect(() => createCache(l, { ttlMs: 1, now: 5 as any })).toThrow(RangeError);
    expect(() => createCache(l, undefined as any)).toThrow(RangeError);
  });
});
