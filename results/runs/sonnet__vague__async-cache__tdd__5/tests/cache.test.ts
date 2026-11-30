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

describe('caching', () => {
  it('returns the loaded value and reuses it within ttl', async () => {
    const loader = vi.fn(async (k: string) => k + '!');
    const cache = createCache(loader, { ttlMs: 100, now: () => 0 });
    expect(await cache.get('a')).toBe('a!');
    expect(await cache.get('a')).toBe('a!');
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('reloads after ttl has passed', async () => {
    let calls = 0;
    let clock = 0;
    const loader = vi.fn(async () => ++calls);
    const cache = createCache(loader, { ttlMs: 100, now: () => clock });
    expect(await cache.get('a')).toBe(1);
    clock = 99;
    expect(await cache.get('a')).toBe(1);
    clock = 100;
    expect(await cache.get('a')).toBe(2);
    expect(loader).toHaveBeenCalledTimes(2);
  });
});

describe('failures', () => {
  it('rejects all concurrent callers and retries on the next get', async () => {
    const d = deferred<string>();
    const loader = vi
      .fn<(k: string) => Promise<string>>()
      .mockImplementationOnce(() => d.promise)
      .mockResolvedValueOnce('ok');
    const cache = createCache(loader, { ttlMs: 100 });
    const r1 = cache.get('a');
    const r2 = cache.get('a');
    const boom = new Error('boom');
    d.reject(boom);
    await expect(r1).rejects.toBe(boom);
    await expect(r2).rejects.toBe(boom);
    expect(await cache.get('a')).toBe('ok');
    expect(loader).toHaveBeenCalledTimes(2);
  });
});

describe('invalidate', () => {
  it('drops a cached value so the next get reloads', async () => {
    let n = 0;
    const loader = vi.fn(async () => ++n);
    const cache = createCache(loader, { ttlMs: 1000 });
    expect(await cache.get('a')).toBe(1);
    cache.invalidate('a');
    expect(await cache.get('a')).toBe(2);
  });

  it('only affects the given key', async () => {
    const loader = vi.fn(async (k: string) => k);
    const cache = createCache(loader, { ttlMs: 1000 });
    await cache.get('a');
    await cache.get('b');
    cache.invalidate('a');
    await cache.get('b');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('does not serve a load that started before the invalidate', async () => {
    const old = deferred<string>();
    const fresh = deferred<string>();
    const loader = vi
      .fn<(k: string) => Promise<string>>()
      .mockImplementationOnce(() => old.promise)
      .mockImplementationOnce(() => fresh.promise);
    const cache = createCache(loader, { ttlMs: 1000 });
    const before = cache.get('a');
    cache.invalidate('a');
    const after = cache.get('a');
    expect(loader).toHaveBeenCalledTimes(2);
    old.resolve('old');
    fresh.resolve('new');
    expect(await after).toBe('new');
    await before;
    expect(await cache.get('a')).toBe('new');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('a stale load finishing last does not overwrite the fresh value', async () => {
    const old = deferred<string>();
    const fresh = deferred<string>();
    const loader = vi
      .fn<(k: string) => Promise<string>>()
      .mockImplementationOnce(() => old.promise)
      .mockImplementationOnce(() => fresh.promise);
    const cache = createCache(loader, { ttlMs: 1000 });
    const before = cache.get('a');
    cache.invalidate('a');
    const after = cache.get('a');
    fresh.resolve('new');
    expect(await after).toBe('new');
    old.resolve('old');
    await before;
    expect(await cache.get('a')).toBe('new');
  });

  it('does not cache a stale load when no new get follows', async () => {
    const old = deferred<string>();
    const loader = vi
      .fn<(k: string) => Promise<string>>()
      .mockImplementationOnce(() => old.promise)
      .mockResolvedValueOnce('new');
    const cache = createCache(loader, { ttlMs: 1000 });
    const before = cache.get('a');
    cache.invalidate('a');
    old.resolve('old');
    await before;
    expect(await cache.get('a')).toBe('new');
  });
});

describe('options validation', () => {
  const loader = async () => 1;
  it.each([-1, NaN, Infinity, -Infinity, '100' as unknown as number, undefined as unknown as number])(
    'throws RangeError for ttlMs=%s',
    (ttlMs) => {
      expect(() => createCache(loader, { ttlMs })).toThrow(RangeError);
    },
  );

  it('throws RangeError when options are missing or now is not a function', () => {
    expect(() => createCache(loader, undefined as never)).toThrow(RangeError);
    expect(() => createCache(loader, { ttlMs: 1, now: 5 as never })).toThrow(RangeError);
  });

  it('accepts ttlMs of 0 (always reload)', async () => {
    const fn = vi.fn(async () => 1);
    const cache = createCache(fn, { ttlMs: 0, now: () => 0 });
    await cache.get('a');
    await cache.get('a');
    expect(fn).toHaveBeenCalledTimes(2);
  });
});

describe('concurrency', () => {
  it('calls the loader once for concurrent gets of the same key', async () => {
    const d = deferred<string>();
    const loader = vi.fn(() => d.promise);
    const cache = createCache(loader, { ttlMs: 100 });
    const all = Promise.all([cache.get('a'), cache.get('a'), cache.get('a')]);
    d.resolve('v');
    expect(await all).toEqual(['v', 'v', 'v']);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('does not share loads between different keys', async () => {
    const loader = vi.fn(async (k: string) => k);
    const cache = createCache(loader, { ttlMs: 100 });
    expect(await Promise.all([cache.get('a'), cache.get('b')])).toEqual(['a', 'b']);
    expect(loader).toHaveBeenCalledTimes(2);
  });
});
