import { describe, expect, it, vi } from 'vitest';
import { createCache } from '../src/index';

function fakeClock(start = 1_000) {
  let t = start;
  return {
    now: () => t,
    advance: (ms: number) => {
      t += ms;
    },
  };
}

/** Loader whose results are resolved manually by the test. */
function deferredLoader<T>() {
  const pending: Array<{ key: string; resolve: (v: T) => void; reject: (e: unknown) => void }> = [];
  const loader = vi.fn(
    (key: string) =>
      new Promise<T>((resolve, reject) => {
        pending.push({ key, resolve, reject });
      }),
  );
  return { loader, pending };
}

describe('createCache: caching and TTL', () => {
  it('returns the loaded value and does not reload within ttlMs', async () => {
    const clock = fakeClock();
    const loader = vi.fn(async (key: string) => `price:${key}`);
    const cache = createCache(loader, { ttlMs: 100, now: clock.now });

    await expect(cache.get('a')).resolves.toBe('price:a');
    clock.advance(99);
    await expect(cache.get('a')).resolves.toBe('price:a');
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('reloads once the value is older than ttlMs', async () => {
    const clock = fakeClock();
    let n = 0;
    const loader = vi.fn(async () => ++n);
    const cache = createCache(loader, { ttlMs: 100, now: clock.now });

    await expect(cache.get('a')).resolves.toBe(1);
    clock.advance(100);
    await expect(cache.get('a')).resolves.toBe(2);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('keeps keys separate', async () => {
    const loader = vi.fn(async (key: string) => key.toUpperCase());
    const cache = createCache(loader, { ttlMs: 1000, now: fakeClock().now });

    await expect(cache.get('a')).resolves.toBe('A');
    await expect(cache.get('b')).resolves.toBe('B');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('with ttlMs 0 never reuses a value', async () => {
    const clock = fakeClock();
    let n = 0;
    const loader = vi.fn(async () => ++n);
    const cache = createCache(loader, { ttlMs: 0, now: clock.now });

    await expect(cache.get('a')).resolves.toBe(1);
    await expect(cache.get('a')).resolves.toBe(2);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('uses Date.now when no clock is given', async () => {
    const loader = vi.fn(async () => 'v');
    const cache = createCache(loader, { ttlMs: 60_000 });

    await cache.get('a');
    await cache.get('a');
    expect(loader).toHaveBeenCalledTimes(1);
  });
});

describe('createCache: concurrent requests', () => {
  it('calls the loader only once for simultaneous gets of the same key', async () => {
    const { loader, pending } = deferredLoader<string>();
    const cache = createCache(loader, { ttlMs: 1000, now: fakeClock().now });

    const p1 = cache.get('a');
    const p2 = cache.get('a');
    const p3 = cache.get('a');
    expect(loader).toHaveBeenCalledTimes(1);

    pending[0].resolve('value');
    await expect(Promise.all([p1, p2, p3])).resolves.toEqual(['value', 'value', 'value']);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('does not share loads between different keys', async () => {
    const { loader, pending } = deferredLoader<string>();
    const cache = createCache(loader, { ttlMs: 1000, now: fakeClock().now });

    const pa = cache.get('a');
    const pb = cache.get('b');
    expect(loader).toHaveBeenCalledTimes(2);

    pending[0].resolve('A');
    pending[1].resolve('B');
    await expect(pa).resolves.toBe('A');
    await expect(pb).resolves.toBe('B');
  });
});

describe('createCache: failures', () => {
  it('gives the loader error to every waiting caller', async () => {
    const { loader, pending } = deferredLoader<string>();
    const cache = createCache(loader, { ttlMs: 1000, now: fakeClock().now });
    const err = new Error('pricing down');

    const p1 = cache.get('a');
    const p2 = cache.get('a');
    pending[0].reject(err);

    await expect(p1).rejects.toBe(err);
    await expect(p2).rejects.toBe(err);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('does not keep a failure: the next get calls the loader again', async () => {
    const loader = vi
      .fn<(key: string) => Promise<string>>()
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce('ok');
    const cache = createCache(loader, { ttlMs: 1000, now: fakeClock().now });

    await expect(cache.get('a')).rejects.toThrow('boom');
    await expect(cache.get('a')).resolves.toBe('ok');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('turns a synchronous throw from the loader into a rejection, not cached', async () => {
    const loader = vi
      .fn<(key: string) => Promise<string>>()
      .mockImplementationOnce(() => {
        throw new Error('sync');
      })
      .mockResolvedValueOnce('ok');
    const cache = createCache(loader, { ttlMs: 1000, now: fakeClock().now });

    await expect(cache.get('a')).rejects.toThrow('sync');
    await expect(cache.get('a')).resolves.toBe('ok');
  });
});

describe('createCache: invalidate', () => {
  it('forces the next get to reload a settled value', async () => {
    let n = 0;
    const loader = vi.fn(async () => ++n);
    const cache = createCache(loader, { ttlMs: 10_000, now: fakeClock().now });

    await expect(cache.get('a')).resolves.toBe(1);
    cache.invalidate('a');
    await expect(cache.get('a')).resolves.toBe(2);
  });

  it('does not affect other keys', async () => {
    const loader = vi.fn(async (key: string) => key);
    const cache = createCache(loader, { ttlMs: 10_000, now: fakeClock().now });

    await cache.get('a');
    await cache.get('b');
    cache.invalidate('a');
    await cache.get('b');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('a get after invalidate never joins a load that started before it', async () => {
    const { loader, pending } = deferredLoader<string>();
    const cache = createCache(loader, { ttlMs: 10_000, now: fakeClock().now });

    const before = cache.get('a'); // read before the price change
    cache.invalidate('a');
    const after = cache.get('a');

    expect(loader).toHaveBeenCalledTimes(2);
    pending[0].resolve('old price');
    pending[1].resolve('new price');

    await expect(before).resolves.toBe('old price');
    await expect(after).resolves.toBe('new price');
  });

  it('a stale in-flight load finishing after invalidate does not populate the cache', async () => {
    const { loader, pending } = deferredLoader<string>();
    const cache = createCache(loader, { ttlMs: 10_000, now: fakeClock().now });

    const before = cache.get('a');
    cache.invalidate('a');
    pending[0].resolve('old price');
    await before;

    const after = cache.get('a');
    expect(loader).toHaveBeenCalledTimes(2);
    pending[1].resolve('new price');
    await expect(after).resolves.toBe('new price');
    await expect(cache.get('a')).resolves.toBe('new price');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('invalidating a key with no entry is a no-op', async () => {
    const loader = vi.fn(async () => 'v');
    const cache = createCache(loader, { ttlMs: 1000, now: fakeClock().now });

    expect(() => cache.invalidate('missing')).not.toThrow();
    await expect(cache.get('missing')).resolves.toBe('v');
  });
});

describe('createCache: option validation', () => {
  const loader = async () => 'v';

  it.each([
    ['negative ttlMs', { ttlMs: -1 }],
    ['NaN ttlMs', { ttlMs: Number.NaN }],
    ['string ttlMs', { ttlMs: '100' as unknown as number }],
    ['missing ttlMs', {} as { ttlMs: number }],
    ['non-function now', { ttlMs: 10, now: 123 as unknown as () => number }],
  ])('throws RangeError for %s', (_name, options) => {
    expect(() => createCache(loader, options)).toThrow(RangeError);
  });

  it('throws RangeError when options is not an object', () => {
    expect(() => createCache(loader, undefined as unknown as { ttlMs: number })).toThrow(RangeError);
  });

  it('accepts ttlMs of 0 and Infinity', () => {
    expect(() => createCache(loader, { ttlMs: 0 })).not.toThrow();
    expect(() => createCache(loader, { ttlMs: Infinity })).not.toThrow();
  });
});
