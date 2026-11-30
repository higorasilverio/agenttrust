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
    d.resolve(1);
    expect(await Promise.all(ps)).toEqual([1, 1, 1]);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('does not cache failures', async () => {
    const loader = vi
      .fn<(k: string) => Promise<number>>()
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValue(2);
    const c = createCache(loader, { ttlMs: 100 });
    await expect(c.get('a')).rejects.toThrow('boom');
    expect(await c.get('a')).toBe(2);
  });

  it('shares failure among concurrent callers', async () => {
    const d = deferred<number>();
    const loader = vi.fn(() => d.promise);
    const c = createCache(loader, { ttlMs: 100 });
    const p1 = c.get('a');
    const p2 = c.get('a');
    d.reject(new Error('x'));
    await expect(p1).rejects.toThrow('x');
    await expect(p2).rejects.toThrow('x');
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('handles synchronous loader throw', async () => {
    const c = createCache(
      (() => {
        throw new Error('sync');
      }) as any,
      { ttlMs: 10 },
    );
    await expect(c.get('a')).rejects.toThrow('sync');
  });

  it('invalidate drops cached value', async () => {
    let v = 1;
    const c = createCache(async () => v, { ttlMs: 1000 });
    expect(await c.get('a')).toBe(1);
    v = 2;
    c.invalidate('a');
    expect(await c.get('a')).toBe(2);
  });

  it('invalidate during in-flight load: stale result is not served or cached', async () => {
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
    d1.resolve(1);
    expect(await old).toBe(1);
    expect(await fresh).toBe(2);
    expect(await c.get('a')).toBe(2);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('stale in-flight failure does not remove newer entry', async () => {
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
    d1.reject(new Error('old'));
    await expect(old).rejects.toThrow('old');
    expect(c.get('a')).toBe(fresh);
    d2.resolve(2);
    expect(await fresh).toBe(2);
  });

  it('keys are independent', async () => {
    const loader = vi.fn(async (k: string) => k);
    const c = createCache(loader, { ttlMs: 100 });
    await c.get('a');
    await c.get('b');
    await c.get('a');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('throws RangeError on invalid options', () => {
    const l = async () => 1;
    for (const ttlMs of [-1, NaN, Infinity, '5' as any, undefined as any]) {
      expect(() => createCache(l, { ttlMs })).toThrow(RangeError);
    }
    expect(() => createCache(l, { ttlMs: 1, now: 5 as any })).toThrow(RangeError);
    expect(() => createCache(l, undefined as any)).toThrow(RangeError);
  });
});
