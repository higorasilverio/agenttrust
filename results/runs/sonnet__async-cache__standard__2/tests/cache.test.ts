import { describe, it, expect, vi } from 'vitest';
import { createCache } from '../src/index';

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('createCache', () => {
  it('caches within ttl and reloads after', async () => {
    let t = 0;
    let n = 0;
    const loader = vi.fn(async (k: string) => `${k}${++n}`);
    const c = createCache(loader, { ttlMs: 100, now: () => t });
    expect(await c.get('a')).toBe('a1');
    t = 99;
    expect(await c.get('a')).toBe('a1');
    t = 100;
    expect(await c.get('a')).toBe('a2');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('ttl counts from load finish', async () => {
    let t = 0;
    const d = deferred<string>();
    const loader = vi.fn(() => d.promise);
    const c = createCache(loader, { ttlMs: 100, now: () => t });
    const p = c.get('a');
    t = 50;
    d.resolve('v');
    await p;
    t = 140;
    await c.get('a');
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('shares in-flight loads', async () => {
    const d = deferred<number>();
    const loader = vi.fn(() => d.promise);
    const c = createCache(loader, { ttlMs: 100 });
    const ps = [c.get('a'), c.get('a')];
    d.resolve(7);
    expect(await Promise.all(ps)).toEqual([7, 7]);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('shares failure, does not cache it, never returns stale value', async () => {
    let t = 0;
    const err = new Error('boom');
    let fail = false;
    const loader = vi.fn(async () => {
      if (fail) throw err;
      return 1;
    });
    const c = createCache(loader, { ttlMs: 10, now: () => t });
    await c.get('a');
    t = 10;
    fail = true;
    const r = await Promise.allSettled([c.get('a'), c.get('a')]);
    expect(r.map((x) => (x as PromiseRejectedResult).reason)).toEqual([err, err]);
    expect(loader).toHaveBeenCalledTimes(2);
    fail = false;
    expect(await c.get('a')).toBe(1);
    expect(loader).toHaveBeenCalledTimes(3);
  });

  it('handles synchronous loader throw', async () => {
    const c = createCache<number>(
      () => {
        throw new Error('sync');
      },
      { ttlMs: 10 },
    );
    await expect(c.get('a')).rejects.toThrow('sync');
  });

  it('invalidate forces reload; unknown key is a no-op', async () => {
    const loader = vi.fn(async () => 1);
    const c = createCache(loader, { ttlMs: 1000 });
    c.invalidate('nope');
    await c.get('a');
    c.invalidate('a');
    await c.get('a');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('invalidate during load: old result not stored, even if it finishes last', async () => {
    const d1 = deferred<string>();
    const d2 = deferred<string>();
    const ds = [d1, d2];
    const loader = vi.fn(() => ds.shift()!.promise);
    const c = createCache(loader, { ttlMs: 1000 });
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

  it('old load finishing first is not stored', async () => {
    const d1 = deferred<string>();
    const d2 = deferred<string>();
    const ds = [d1, d2];
    const loader = vi.fn(() => ds.shift()!.promise);
    const c = createCache(loader, { ttlMs: 1000 });
    const p1 = c.get('a');
    c.invalidate('a');
    d1.resolve('old');
    await p1;
    const p2 = c.get('a');
    d2.resolve('new');
    expect(await p2).toBe('new');
    expect(await c.get('a')).toBe('new');
  });

  it('old failing load does not disturb new load', async () => {
    const d1 = deferred<string>();
    const d2 = deferred<string>();
    const ds = [d1, d2];
    const loader = vi.fn(() => ds.shift()!.promise);
    const c = createCache(loader, { ttlMs: 1000 });
    const p1 = c.get('a');
    c.invalidate('a');
    const p2 = c.get('a');
    d1.reject(new Error('x'));
    await expect(p1).rejects.toThrow('x');
    const p3 = c.get('a');
    d2.resolve('new');
    expect(await p3).toBe('new');
    expect(await p2).toBe('new');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('keys are independent', async () => {
    const slow = deferred<string>();
    const loader = vi.fn((k: string) => (k === 'slow' ? slow.promise : Promise.resolve(k)));
    const c = createCache(loader, { ttlMs: 1000 });
    const ps = c.get('slow');
    expect(await c.get('b')).toBe('b');
    c.invalidate('b');
    slow.resolve('s');
    expect(await ps).toBe('s');
    expect(await c.get('slow')).toBe('s');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('validates ttlMs', () => {
    for (const ttlMs of [0, -1, NaN, Infinity, -Infinity, '5' as unknown as number]) {
      expect(() => createCache(async () => 1, { ttlMs })).toThrow(RangeError);
    }
  });

  it('caches have separate state', async () => {
    const loader = vi.fn(async () => 1);
    const a = createCache(loader, { ttlMs: 1000 });
    const b = createCache(loader, { ttlMs: 1000 });
    await a.get('k');
    await b.get('k');
    expect(loader).toHaveBeenCalledTimes(2);
  });
});
