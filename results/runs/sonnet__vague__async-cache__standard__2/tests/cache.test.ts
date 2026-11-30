import { describe, it, expect, vi } from 'vitest';
import { createCache } from '../src/index';

function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((a) => {
    resolve = a;
  });
  return { promise, resolve };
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
    d.resolve(7);
    expect(await Promise.all(ps)).toEqual([7, 7, 7]);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('does not cache failures', async () => {
    const loader = vi
      .fn<(k: string) => Promise<number>>()
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValue(1);
    const c = createCache(loader, { ttlMs: 100 });
    const [r1, r2] = await Promise.allSettled([c.get('a'), c.get('a')]);
    expect(r1.status).toBe('rejected');
    expect(r2.status).toBe('rejected');
    expect(await c.get('a')).toBe(1);
  });

  it('handles synchronous loader throw', async () => {
    const loader = vi.fn((): Promise<number> => {
      throw new Error('sync');
    });
    const c = createCache(loader, { ttlMs: 100 });
    await expect(c.get('a')).rejects.toThrow('sync');
    await expect(c.get('a')).rejects.toThrow('sync');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('invalidate drops cached value', async () => {
    let v = 1;
    const c = createCache(async () => v, { ttlMs: 1000 });
    expect(await c.get('a')).toBe(1);
    v = 2;
    c.invalidate('a');
    expect(await c.get('a')).toBe(2);
  });

  it('invalidate during in-flight load: later get is fresh and stale result is not cached', async () => {
    const d1 = deferred<string>();
    const d2 = deferred<string>();
    const loader = vi.fn().mockReturnValueOnce(d1.promise).mockReturnValueOnce(d2.promise);
    const c = createCache<string>(loader, { ttlMs: 1000 });
    const p1 = c.get('a');
    c.invalidate('a');
    const p2 = c.get('a');
    expect(loader).toHaveBeenCalledTimes(2);
    d2.resolve('new');
    d1.resolve('old');
    expect(await p1).toBe('old');
    expect(await p2).toBe('new');
    expect(await c.get('a')).toBe('new');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('stale in-flight result is not cached', async () => {
    const d1 = deferred<string>();
    const loader = vi.fn().mockReturnValueOnce(d1.promise).mockResolvedValueOnce('new');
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
    for (const ttlMs of [-1, NaN, Infinity, '5' as unknown as number]) {
      expect(() => createCache(l, { ttlMs })).toThrow(RangeError);
    }
    expect(() => createCache(l, { ttlMs: 1, now: 5 as unknown as () => number })).toThrow(RangeError);
  });
});
