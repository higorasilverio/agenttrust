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

function clock(start = 0) {
  let t = start;
  return {
    now: () => t,
    advance: (ms: number) => {
      t += ms;
    },
  };
}

describe('createCache: options validation', () => {
  it('throws RangeError for invalid ttlMs', () => {
    const loader = vi.fn(async (k: string) => k);
    expect(() => createCache(loader, { ttlMs: -1 })).toThrow(RangeError);
    expect(() => createCache(loader, { ttlMs: NaN })).toThrow(RangeError);
    expect(() => createCache(loader, { ttlMs: '100' as unknown as number })).toThrow(RangeError);
  });

  it('throws RangeError for non-function now', () => {
    const loader = vi.fn(async (k: string) => k);
    expect(() =>
      createCache(loader, { ttlMs: 10, now: 5 as unknown as () => number }),
    ).toThrow(RangeError);
  });

  it('accepts ttlMs of 0', () => {
    expect(() => createCache(async (k: string) => k, { ttlMs: 0 })).not.toThrow();
  });
});

describe('createCache: get and TTL', () => {
  it('returns the loaded value', async () => {
    const cache = createCache(async (k: string) => `value:${k}`, { ttlMs: 1000 });
    await expect(cache.get('a')).resolves.toBe('value:a');
  });

  it('serves repeated gets from cache without reloading', async () => {
    const loader = vi.fn(async (k: string) => `v-${k}`);
    const c = clock();
    const cache = createCache(loader, { ttlMs: 1000, now: c.now });
    await cache.get('a');
    c.advance(500);
    await expect(cache.get('a')).resolves.toBe('v-a');
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('reloads after ttlMs has passed', async () => {
    let n = 0;
    const loader = vi.fn(async () => ++n);
    const c = clock();
    const cache = createCache(loader, { ttlMs: 1000, now: c.now });
    await expect(cache.get('a')).resolves.toBe(1);
    c.advance(999);
    await expect(cache.get('a')).resolves.toBe(1);
    c.advance(1);
    await expect(cache.get('a')).resolves.toBe(2);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('keeps keys independent', async () => {
    const loader = vi.fn(async (k: string) => k.toUpperCase());
    const cache = createCache(loader, { ttlMs: 1000 });
    await expect(cache.get('a')).resolves.toBe('A');
    await expect(cache.get('b')).resolves.toBe('B');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('ttlMs 0 never serves a cached value', async () => {
    let n = 0;
    const loader = vi.fn(async () => ++n);
    const c = clock();
    const cache = createCache(loader, { ttlMs: 0, now: c.now });
    await expect(cache.get('a')).resolves.toBe(1);
    await expect(cache.get('a')).resolves.toBe(2);
  });
});

describe('createCache: single-flight', () => {
  it('calls the loader once for concurrent gets of the same key', async () => {
    const d = deferred<string>();
    const loader = vi.fn(() => d.promise);
    const cache = createCache(loader, { ttlMs: 1000 });

    const results = Promise.all([cache.get('a'), cache.get('a'), cache.get('a')]);
    d.resolve('x');
    await expect(results).resolves.toEqual(['x', 'x', 'x']);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('loads different keys concurrently', async () => {
    const loader = vi.fn(async (k: string) => k);
    const cache = createCache(loader, { ttlMs: 1000 });
    await Promise.all([cache.get('a'), cache.get('b')]);
    expect(loader).toHaveBeenCalledTimes(2);
  });
});

describe('createCache: failures', () => {
  it('passes the loader error to callers', async () => {
    const err = new Error('boom');
    const cache = createCache(async () => {
      throw err;
    }, { ttlMs: 1000 });
    await expect(cache.get('a')).rejects.toBe(err);
  });

  it('shares a failing in-flight load among concurrent callers', async () => {
    const d = deferred<string>();
    const loader = vi.fn(() => d.promise);
    const cache = createCache(loader, { ttlMs: 1000 });
    const p1 = cache.get('a');
    const p2 = cache.get('a');
    d.reject(new Error('fail'));
    await expect(p1).rejects.toThrow('fail');
    await expect(p2).rejects.toThrow('fail');
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('does not keep a failure: next get retries', async () => {
    let calls = 0;
    const loader = vi.fn(async () => {
      calls++;
      if (calls === 1) throw new Error('first fails');
      return 'ok';
    });
    const cache = createCache(loader, { ttlMs: 1000 });
    await expect(cache.get('a')).rejects.toThrow('first fails');
    await expect(cache.get('a')).resolves.toBe('ok');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('handles a loader that throws synchronously', async () => {
    const cache = createCache((() => {
      throw new Error('sync');
    }) as unknown as (k: string) => Promise<string>, { ttlMs: 1000 });
    await expect(cache.get('a')).rejects.toThrow('sync');
  });
});

describe('createCache: invalidate', () => {
  it('forces the next get to reload', async () => {
    let n = 0;
    const loader = vi.fn(async () => ++n);
    const cache = createCache(loader, { ttlMs: 10_000 });
    await expect(cache.get('a')).resolves.toBe(1);
    cache.invalidate('a');
    await expect(cache.get('a')).resolves.toBe(2);
  });

  it('does not affect other keys', async () => {
    const loader = vi.fn(async (k: string) => k);
    const cache = createCache(loader, { ttlMs: 10_000 });
    await cache.get('a');
    await cache.get('b');
    cache.invalidate('a');
    await cache.get('b');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('never returns a value read before the change, even if the old load finishes later', async () => {
    const old = deferred<string>();
    const fresh = deferred<string>();
    const loader = vi
      .fn<(k: string) => Promise<string>>()
      .mockReturnValueOnce(old.promise)
      .mockReturnValueOnce(fresh.promise);
    const cache = createCache(loader, { ttlMs: 10_000 });

    const before = cache.get('a'); // load starts, reads old price
    cache.invalidate('a'); // price changed
    const after = cache.get('a'); // must not join the old load

    expect(loader).toHaveBeenCalledTimes(2);

    old.resolve('old-price');
    fresh.resolve('new-price');
    await expect(before).resolves.toBe('old-price');
    await expect(after).resolves.toBe('new-price');
  });

  it('a stale in-flight load does not overwrite the cache after invalidate', async () => {
    const old = deferred<string>();
    const loader = vi
      .fn<(k: string) => Promise<string>>()
      .mockReturnValueOnce(old.promise)
      .mockResolvedValueOnce('new-price');
    const cache = createCache(loader, { ttlMs: 10_000 });

    const before = cache.get('a');
    cache.invalidate('a');
    old.resolve('old-price');
    await expect(before).resolves.toBe('old-price');

    // The old result must not be cached: a fresh get loads again.
    await expect(cache.get('a')).resolves.toBe('new-price');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('invalidate during a load followed by a failure does not leave state behind', async () => {
    const old = deferred<string>();
    const loader = vi
      .fn<(k: string) => Promise<string>>()
      .mockReturnValueOnce(old.promise)
      .mockResolvedValueOnce('fresh');
    const cache = createCache(loader, { ttlMs: 10_000 });

    const before = cache.get('a');
    cache.invalidate('a');
    old.reject(new Error('old failed'));
    await expect(before).rejects.toThrow('old failed');
    await expect(cache.get('a')).resolves.toBe('fresh');
  });

  it('invalidating an unknown key is a no-op', () => {
    const cache = createCache(async (k: string) => k, { ttlMs: 10 });
    expect(() => cache.invalidate('missing')).not.toThrow();
  });
});
