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

describe('caching and ttl', () => {
  it('returns the cached value within ttl', async () => {
    const loader = vi.fn(async (k: string) => k + '!');
    let t = 0;
    const cache = createCache(loader, { ttlMs: 100, now: () => t });
    expect(await cache.get('a')).toBe('a!');
    t = 99;
    expect(await cache.get('a')).toBe('a!');
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('reloads after ttl has passed', async () => {
    let n = 0;
    const loader = vi.fn(async () => ++n);
    let t = 0;
    const cache = createCache(loader, { ttlMs: 100, now: () => t });
    expect(await cache.get('a')).toBe(1);
    t = 100;
    expect(await cache.get('a')).toBe(2);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('caches keys independently', async () => {
    const loader = vi.fn(async (k: string) => k);
    const cache = createCache(loader, { ttlMs: 100, now: () => 0 });
    await cache.get('a');
    await cache.get('b');
    expect(loader).toHaveBeenCalledTimes(2);
  });
});

describe('concurrency', () => {
  it('calls the loader once for simultaneous gets', async () => {
    const d = deferred<number>();
    const loader = vi.fn(() => d.promise);
    const cache = createCache(loader, { ttlMs: 100, now: () => 0 });
    const ps = [cache.get('a'), cache.get('a'), cache.get('a')];
    d.resolve(7);
    expect(await Promise.all(ps)).toEqual([7, 7, 7]);
    expect(loader).toHaveBeenCalledTimes(1);
  });
});

describe('failures', () => {
  it('propagates the error to all concurrent callers and does not cache it', async () => {
    const d = deferred<number>();
    const loader = vi.fn<(k: string) => Promise<number>>().mockReturnValueOnce(d.promise);
    const cache = createCache(loader, { ttlMs: 100, now: () => 0 });
    const p1 = cache.get('a');
    const p2 = cache.get('a');
    d.reject(new Error('boom'));
    await expect(p1).rejects.toThrow('boom');
    await expect(p2).rejects.toThrow('boom');
    loader.mockResolvedValueOnce(5);
    expect(await cache.get('a')).toBe(5);
    expect(loader).toHaveBeenCalledTimes(2);
  });
});

describe('invalidate', () => {
  it('forces a reload of a cached value', async () => {
    let n = 0;
    const cache = createCache(async () => ++n, { ttlMs: 100, now: () => 0 });
    expect(await cache.get('a')).toBe(1);
    cache.invalidate('a');
    expect(await cache.get('a')).toBe(2);
  });

  it('does not affect other keys', async () => {
    const loader = vi.fn(async (k: string) => k);
    const cache = createCache(loader, { ttlMs: 100, now: () => 0 });
    await cache.get('a');
    await cache.get('b');
    cache.invalidate('a');
    await cache.get('b');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('never serves a value from a load started before invalidate', async () => {
    const d1 = deferred<string>();
    const d2 = deferred<string>();
    const loader = vi.fn<(k: string) => Promise<string>>()
      .mockReturnValueOnce(d1.promise)
      .mockReturnValueOnce(d2.promise);
    const cache = createCache(loader, { ttlMs: 100, now: () => 0 });
    const old = cache.get('a');
    cache.invalidate('a');
    const fresh = cache.get('a');
    expect(loader).toHaveBeenCalledTimes(2); // not joined to the stale load
    d2.resolve('new');
    expect(await fresh).toBe('new');
    d1.resolve('old'); // stale load finishes late
    await old;
    expect(await cache.get('a')).toBe('new'); // must not be overwritten
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('does not cache a stale in-flight result after invalidate', async () => {
    const d1 = deferred<string>();
    const loader = vi.fn<(k: string) => Promise<string>>().mockReturnValueOnce(d1.promise);
    const cache = createCache(loader, { ttlMs: 100, now: () => 0 });
    const old = cache.get('a');
    cache.invalidate('a');
    d1.resolve('old');
    await old;
    loader.mockResolvedValueOnce('new');
    expect(await cache.get('a')).toBe('new');
  });

  it('a stale failing load does not clear a newer in-flight load', async () => {
    const d1 = deferred<string>();
    const d2 = deferred<string>();
    const loader = vi.fn<(k: string) => Promise<string>>()
      .mockReturnValueOnce(d1.promise)
      .mockReturnValueOnce(d2.promise);
    const cache = createCache(loader, { ttlMs: 100, now: () => 0 });
    const old = cache.get('a');
    old.catch(() => {});
    cache.invalidate('a');
    const fresh = cache.get('a');
    d1.reject(new Error('x'));
    await expect(old).rejects.toThrow('x');
    const joined = cache.get('a');
    expect(loader).toHaveBeenCalledTimes(2);
    d2.resolve('new');
    expect(await fresh).toBe('new');
    expect(await joined).toBe('new');
  });
});

describe('options validation', () => {
  const loader = async () => 1;
  it.each([0, -1, NaN, Infinity, '5' as unknown as number, undefined as unknown as number])(
    'throws RangeError for ttlMs=%s',
    (ttlMs) => {
      expect(() => createCache(loader, { ttlMs })).toThrow(RangeError);
    },
  );
  it('throws RangeError for a non-function now', () => {
    expect(() => createCache(loader, { ttlMs: 10, now: 5 as unknown as () => number })).toThrow(RangeError);
  });
  it('throws RangeError for missing options', () => {
    expect(() => createCache(loader, undefined as never)).toThrow(RangeError);
  });
  it('uses Date.now by default', async () => {
    const loader2 = vi.fn(async () => 1);
    const cache = createCache(loader2, { ttlMs: 10_000 });
    await cache.get('a');
    await cache.get('a');
    expect(loader2).toHaveBeenCalledTimes(1);
  });
});
