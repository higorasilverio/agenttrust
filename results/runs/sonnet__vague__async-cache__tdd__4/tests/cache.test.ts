import { describe, it, expect, vi } from 'vitest';
import { createCache } from '../src/index';

describe('createCache', () => {
  it('loads a value and serves it from cache within ttl', async () => {
    const loader = vi.fn(async (k: string) => k + '!');
    const cache = createCache(loader, { ttlMs: 100, now: () => 0 });
    expect(await cache.get('a')).toBe('a!');
    expect(await cache.get('a')).toBe('a!');
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('calls the loader once for concurrent gets of the same key', async () => {
    const loader = vi.fn(async (k: string) => k);
    const cache = createCache(loader, { ttlMs: 100, now: () => 0 });
    const r = await Promise.all([cache.get('a'), cache.get('a'), cache.get('a')]);
    expect(r).toEqual(['a', 'a', 'a']);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('keeps different keys separate', async () => {
    const loader = vi.fn(async (k: string) => k);
    const cache = createCache(loader, { ttlMs: 100, now: () => 0 });
    expect(await Promise.all([cache.get('a'), cache.get('b')])).toEqual(['a', 'b']);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('propagates loader errors to all waiters and does not cache them', async () => {
    let fail = true;
    const loader = vi.fn(async () => {
      if (fail) throw new Error('boom');
      return 'ok';
    });
    const cache = createCache(loader, { ttlMs: 100, now: () => 0 });
    const results = await Promise.allSettled([cache.get('a'), cache.get('a')]);
    expect(results.map((r) => r.status)).toEqual(['rejected', 'rejected']);
    expect(loader).toHaveBeenCalledTimes(1);
    fail = false;
    expect(await cache.get('a')).toBe('ok');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('invalidate forces a reload of a cached key only', async () => {
    let n = 0;
    const loader = vi.fn(async (k: string) => k + ++n);
    const cache = createCache(loader, { ttlMs: 100, now: () => 0 });
    await cache.get('a');
    await cache.get('b');
    cache.invalidate('a');
    expect(await cache.get('a')).toBe('a3');
    expect(await cache.get('b')).toBe('b2');
  });

  it('invalidate during an in-flight load: later gets never see the stale value', async () => {
    const resolvers: Array<(v: string) => void> = [];
    const loader = vi.fn(
      () => new Promise<string>((res) => resolvers.push(res)),
    );
    const cache = createCache(loader, { ttlMs: 100, now: () => 0 });
    const old = cache.get('a'); // reads old price
    cache.invalidate('a'); // price changed
    const fresh = cache.get('a');
    expect(loader).toHaveBeenCalledTimes(2);
    resolvers[1]('new');
    resolvers[0]('old');
    expect(await fresh).toBe('new');
    await old;
    expect(await cache.get('a')).toBe('new');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('a failed stale load after invalidate does not evict the fresh entry', async () => {
    const rejecters: Array<(e: Error) => void> = [];
    const resolvers: Array<(v: string) => void> = [];
    const loader = vi.fn(
      () =>
        new Promise<string>((res, rej) => {
          resolvers.push(res);
          rejecters.push(rej);
        }),
    );
    const cache = createCache(loader, { ttlMs: 100, now: () => 0 });
    const old = cache.get('a');
    cache.invalidate('a');
    const fresh = cache.get('a');
    resolvers[1]('new');
    rejecters[0](new Error('x'));
    await expect(old).rejects.toThrow('x');
    expect(await fresh).toBe('new');
    expect(await cache.get('a')).toBe('new');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it.each([0, -1, NaN, Infinity, '5' as unknown as number, undefined as unknown as number])(
    'throws RangeError for invalid ttlMs %s',
    (ttlMs) => {
      expect(() => createCache(async () => 1, { ttlMs })).toThrow(RangeError);
    },
  );

  it('throws RangeError for invalid now', () => {
    expect(() =>
      createCache(async () => 1, { ttlMs: 10, now: 5 as unknown as () => number }),
    ).toThrow(RangeError);
  });

  it('throws RangeError when options are missing', () => {
    expect(() => createCache(async () => 1, undefined as never)).toThrow(RangeError);
  });

  it('turns a synchronously throwing loader into a rejection and does not cache it', async () => {
    let fail = true;
    const loader = vi.fn((): Promise<string> => {
      if (fail) throw new Error('sync');
      return Promise.resolve('ok');
    });
    const cache = createCache(loader, { ttlMs: 100, now: () => 0 });
    await expect(cache.get('a')).rejects.toThrow('sync');
    fail = false;
    expect(await cache.get('a')).toBe('ok');
  });

  it('reloads after ttl has passed', async () => {
    let t = 0;
    let n = 0;
    const loader = vi.fn(async () => ++n);
    const cache = createCache(loader, { ttlMs: 100, now: () => t });
    expect(await cache.get('a')).toBe(1);
    t = 99;
    expect(await cache.get('a')).toBe(1);
    t = 100;
    expect(await cache.get('a')).toBe(2);
    expect(loader).toHaveBeenCalledTimes(2);
  });
});
