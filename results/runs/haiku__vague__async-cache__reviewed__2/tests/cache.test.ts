import { describe, it, expect, vi } from 'vitest';
import { createCache } from '../src/index';

function fakeClock(start = 0) {
  let t = start;
  return {
    now: () => t,
    advance: (ms: number) => {
      t += ms;
    },
  };
}

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('createCache: caching and ttl', () => {
  it('returns the loaded value', async () => {
    const loader = vi.fn(async (key: string) => `price:${key}`);
    const cache = createCache(loader, { ttlMs: 1000, now: fakeClock().now });
    await expect(cache.get('a')).resolves.toBe('price:a');
    expect(loader).toHaveBeenCalledTimes(1);
    expect(loader).toHaveBeenCalledWith('a');
  });

  it('serves repeated gets from the cache within ttl', async () => {
    const clock = fakeClock();
    const loader = vi.fn(async () => 42);
    const cache = createCache(loader, { ttlMs: 1000, now: clock.now });
    await cache.get('a');
    clock.advance(999);
    await expect(cache.get('a')).resolves.toBe(42);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('reloads once the ttl has passed', async () => {
    const clock = fakeClock();
    let n = 0;
    const loader = vi.fn(async () => ++n);
    const cache = createCache(loader, { ttlMs: 1000, now: clock.now });
    await expect(cache.get('a')).resolves.toBe(1);
    clock.advance(1000);
    await expect(cache.get('a')).resolves.toBe(2);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('caches keys independently', async () => {
    const loader = vi.fn(async (key: string) => key.toUpperCase());
    const cache = createCache(loader, { ttlMs: 1000, now: fakeClock().now });
    await expect(cache.get('a')).resolves.toBe('A');
    await expect(cache.get('b')).resolves.toBe('B');
    await expect(cache.get('a')).resolves.toBe('A');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('uses Date.now by default', async () => {
    const spy = vi.spyOn(Date, 'now').mockReturnValue(0);
    try {
      const loader = vi.fn(async () => 'x');
      const cache = createCache(loader, { ttlMs: 100 });
      await cache.get('a');
      spy.mockReturnValue(99);
      await cache.get('a');
      expect(loader).toHaveBeenCalledTimes(1);
      spy.mockReturnValue(100);
      await cache.get('a');
      expect(loader).toHaveBeenCalledTimes(2);
    } finally {
      spy.mockRestore();
    }
  });

  it('ttlMs of 0 never serves a stored value', async () => {
    const loader = vi.fn(async () => 'x');
    const cache = createCache(loader, { ttlMs: 0, now: fakeClock().now });
    await cache.get('a');
    await cache.get('a');
    expect(loader).toHaveBeenCalledTimes(2);
  });
});

describe('createCache: concurrent requests', () => {
  it('calls the loader once for concurrent gets of the same key', async () => {
    const d = deferred<string>();
    const loader = vi.fn(() => d.promise);
    const cache = createCache(loader, { ttlMs: 1000, now: fakeClock().now });
    const results = Promise.all([cache.get('a'), cache.get('a'), cache.get('a')]);
    d.resolve('v');
    await expect(results).resolves.toEqual(['v', 'v', 'v']);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('joins an in-flight load even after ttl would have passed', async () => {
    const clock = fakeClock();
    const d = deferred<string>();
    const loader = vi.fn(() => d.promise);
    const cache = createCache(loader, { ttlMs: 100, now: clock.now });
    const first = cache.get('a');
    clock.advance(500);
    const second = cache.get('a');
    d.resolve('v');
    await expect(Promise.all([first, second])).resolves.toEqual(['v', 'v']);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('loads different keys in parallel', async () => {
    const loader = vi.fn(async (key: string) => key);
    const cache = createCache(loader, { ttlMs: 1000, now: fakeClock().now });
    await Promise.all([cache.get('a'), cache.get('b')]);
    expect(loader).toHaveBeenCalledTimes(2);
  });
});

describe('createCache: failures', () => {
  it('passes the loader error to the caller', async () => {
    const err = new Error('boom');
    const cache = createCache(async () => {
      throw err;
    }, { ttlMs: 1000, now: fakeClock().now });
    await expect(cache.get('a')).rejects.toBe(err);
  });

  it('passes the error to all concurrent callers', async () => {
    const err = new Error('boom');
    const d = deferred<string>();
    const loader = vi.fn(() => d.promise);
    const cache = createCache(loader, { ttlMs: 1000, now: fakeClock().now });
    const a = cache.get('a');
    const b = cache.get('a');
    d.reject(err);
    await expect(a).rejects.toBe(err);
    await expect(b).rejects.toBe(err);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('does not keep a failure: the next get retries', async () => {
    const loader = vi
      .fn<(key: string) => Promise<string>>()
      .mockRejectedValueOnce(new Error('down'))
      .mockResolvedValueOnce('ok');
    const cache = createCache(loader, { ttlMs: 1000, now: fakeClock().now });
    await expect(cache.get('a')).rejects.toThrow('down');
    await expect(cache.get('a')).resolves.toBe('ok');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('converts a synchronous throw from the loader into a rejection', async () => {
    const loader = vi.fn((): Promise<string> => {
      throw new Error('sync');
    });
    const cache = createCache(loader, { ttlMs: 1000, now: fakeClock().now });
    await expect(cache.get('a')).rejects.toThrow('sync');
    await expect(cache.get('a')).rejects.toThrow('sync');
    expect(loader).toHaveBeenCalledTimes(2);
  });
});

describe('createCache: invalidate', () => {
  it('forces the next get to load again', async () => {
    let n = 0;
    const loader = vi.fn(async () => ++n);
    const cache = createCache(loader, { ttlMs: 10_000, now: fakeClock().now });
    await expect(cache.get('a')).resolves.toBe(1);
    cache.invalidate('a');
    await expect(cache.get('a')).resolves.toBe(2);
  });

  it('only affects the given key', async () => {
    const loader = vi.fn(async (key: string) => key);
    const cache = createCache(loader, { ttlMs: 10_000, now: fakeClock().now });
    await cache.get('a');
    await cache.get('b');
    cache.invalidate('a');
    await cache.get('b');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('never returns a value read before the change, even if that load was in flight', async () => {
    const old = deferred<string>();
    const fresh = deferred<string>();
    const loader = vi
      .fn<(key: string) => Promise<string>>()
      .mockReturnValueOnce(old.promise)
      .mockReturnValueOnce(fresh.promise);
    const cache = createCache(loader, { ttlMs: 10_000, now: fakeClock().now });

    const before = cache.get('a'); // load started before the price change
    cache.invalidate('a');
    const after = cache.get('a'); // must not join the old load

    old.resolve('old-price');
    fresh.resolve('new-price');

    await expect(before).resolves.toBe('old-price');
    await expect(after).resolves.toBe('new-price');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('does not store a stale in-flight result after invalidate', async () => {
    const old = deferred<string>();
    const loader = vi
      .fn<(key: string) => Promise<string>>()
      .mockReturnValueOnce(old.promise)
      .mockResolvedValueOnce('new-price');
    const cache = createCache(loader, { ttlMs: 10_000, now: fakeClock().now });

    const before = cache.get('a');
    cache.invalidate('a');
    old.resolve('old-price');
    await before;

    await expect(cache.get('a')).resolves.toBe('new-price');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('invalidating an unknown key is a no-op', async () => {
    const loader = vi.fn(async () => 'x');
    const cache = createCache(loader, { ttlMs: 1000, now: fakeClock().now });
    expect(() => cache.invalidate('missing')).not.toThrow();
    await expect(cache.get('missing')).resolves.toBe('x');
  });
});

describe('createCache: option validation', () => {
  const loader = async () => 'x';

  it.each([
    ['negative ttlMs', { ttlMs: -1 }],
    ['NaN ttlMs', { ttlMs: NaN }],
    ['string ttlMs', { ttlMs: '100' as unknown as number }],
    ['non-function now', { ttlMs: 100, now: 5 as unknown as () => number }],
  ])('throws RangeError for %s', (_name, options) => {
    expect(() => createCache(loader, options)).toThrow(RangeError);
  });

  it('throws RangeError for a non-function loader', () => {
    expect(() =>
      createCache(undefined as unknown as typeof loader, { ttlMs: 100 }),
    ).toThrow(RangeError);
  });

  it('accepts ttlMs of 0 and Infinity', () => {
    expect(() => createCache(loader, { ttlMs: 0 })).not.toThrow();
    expect(() => createCache(loader, { ttlMs: Infinity })).not.toThrow();
  });
});
