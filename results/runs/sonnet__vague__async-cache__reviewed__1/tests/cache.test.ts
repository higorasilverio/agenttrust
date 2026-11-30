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
    const loader = vi.fn().mockRejectedValueOnce(new Error('boom')).mockResolvedValue(2);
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

  it('turns synchronous loader throws into rejections', async () => {
    const c = createCache(
      () => {
        throw new Error('sync');
      },
      { ttlMs: 100 },
    );
    await expect(c.get('a')).rejects.toThrow('sync');
  });

  it('invalidate drops cached value', async () => {
    let n = 0;
    const c = createCache(async () => ++n, { ttlMs: 1000 });
    expect(await c.get('a')).toBe(1);
    c.invalidate('a');
    expect(await c.get('a')).toBe(2);
  });

  it('invalidate during in-flight load: stale result is not served later', async () => {
    const d1 = deferred<string>();
    const d2 = deferred<string>();
    const loader = vi.fn().mockReturnValueOnce(d1.promise).mockReturnValueOnce(d2.promise);
    const c = createCache<string>(loader, { ttlMs: 1000 });
    const p1 = c.get('a');
    c.invalidate('a');
    const p2 = c.get('a');
    expect(loader).toHaveBeenCalledTimes(2);
    d2.resolve('new');
    expect(await p2).toBe('new');
    d1.resolve('old');
    await p1;
    expect(await c.get('a')).toBe('new');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('invalidated in-flight result is not cached', async () => {
    const d1 = deferred<string>();
    const loader = vi.fn().mockReturnValueOnce(d1.promise).mockResolvedValue('new');
    const c = createCache<string>(loader, { ttlMs: 1000 });
    const p1 = c.get('a');
    c.invalidate('a');
    d1.resolve('old');
    await p1;
    expect(await c.get('a')).toBe('new');
  });

  it('keys are independent', async () => {
    const loader = vi.fn(async (k: string) => k);
    const c = createCache(loader, { ttlMs: 100 });
    await c.get('a');
    await c.get('b');
    c.invalidate('a');
    await c.get('b');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('rejects invalid options with RangeError', () => {
    const l = async () => 1;
    for (const ttlMs of [-1, NaN, Infinity, '5' as any, undefined as any]) {
      expect(() => createCache(l, { ttlMs })).toThrow(RangeError);
    }
    expect(() => createCache(l, { ttlMs: 1, now: 5 as any })).toThrow(RangeError);
  });
});
