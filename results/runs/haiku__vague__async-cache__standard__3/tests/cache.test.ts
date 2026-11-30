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

/** A loader whose calls can be resolved/rejected by the test. */
function controlledLoader<T>() {
  const pending: Array<{ key: string; resolve: (v: T) => void; reject: (e: unknown) => void }> = [];
  const fn = vi.fn(
    (key: string) =>
      new Promise<T>((resolve, reject) => {
        pending.push({ key, resolve, reject });
      }),
  );
  return { fn, pending };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

describe('createCache: basic get and TTL', () => {
  it('returns the loaded value', async () => {
    const loader = vi.fn(async (key: string) => `price:${key}`);
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });
    await expect(cache.get('a')).resolves.toBe('price:a');
  });

  it('serves repeated gets from cache without calling the loader again', async () => {
    const loader = vi.fn(async (key: string) => `v:${key}`);
    const clock = fakeClock();
    const cache = createCache(loader, { ttlMs: 1000, now: clock.now });

    await cache.get('a');
    clock.advance(999);
    await expect(cache.get('a')).resolves.toBe('v:a');
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('reloads once the ttl has passed', async () => {
    let n = 0;
    const loader = vi.fn(async () => ++n);
    const clock = fakeClock();
    const cache = createCache(loader, { ttlMs: 1000, now: clock.now });

    await expect(cache.get('a')).resolves.toBe(1);
    clock.advance(1000);
    await expect(cache.get('a')).resolves.toBe(2);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('keeps keys separate', async () => {
    const loader = vi.fn(async (key: string) => key.toUpperCase());
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

    await expect(cache.get('a')).resolves.toBe('A');
    await expect(cache.get('b')).resolves.toBe('B');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('uses Date.now by default', async () => {
    const spy = vi.spyOn(Date, 'now').mockReturnValue(0);
    try {
      const loader = vi.fn(async () => 'x');
      const cache = createCache(loader, { ttlMs: 50 });
      await cache.get('a');
      spy.mockReturnValue(49);
      await cache.get('a');
      expect(loader).toHaveBeenCalledTimes(1);
      spy.mockReturnValue(50);
      await cache.get('a');
      expect(loader).toHaveBeenCalledTimes(2);
    } finally {
      spy.mockRestore();
    }
  });
});

describe('createCache: concurrent requests', () => {
  it('calls the loader only once for simultaneous gets of the same key', async () => {
    const { fn, pending } = controlledLoader<number>();
    const cache = createCache(fn, { ttlMs: 1000, now: () => 0 });

    const p1 = cache.get('a');
    const p2 = cache.get('a');
    const p3 = cache.get('a');
    expect(fn).toHaveBeenCalledTimes(1);

    pending[0].resolve(42);
    await expect(Promise.all([p1, p2, p3])).resolves.toEqual([42, 42, 42]);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('does not share loads between different keys', async () => {
    const { fn, pending } = controlledLoader<string>();
    const cache = createCache(fn, { ttlMs: 1000, now: () => 0 });

    const pa = cache.get('a');
    const pb = cache.get('b');
    expect(fn).toHaveBeenCalledTimes(2);
    pending[0].resolve('A');
    pending[1].resolve('B');
    await expect(pa).resolves.toBe('A');
    await expect(pb).resolves.toBe('B');
  });
});

describe('createCache: errors', () => {
  it('passes the loader error to all waiting callers', async () => {
    const { fn, pending } = controlledLoader<number>();
    const cache = createCache(fn, { ttlMs: 1000, now: () => 0 });
    const err = new Error('boom');

    const p1 = cache.get('a');
    const p2 = cache.get('a');
    pending[0].reject(err);

    await expect(p1).rejects.toBe(err);
    await expect(p2).rejects.toBe(err);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('does not keep a failure: the next get calls the loader again', async () => {
    let fail = true;
    const loader = vi.fn(async () => {
      if (fail) throw new Error('down');
      return 'ok';
    });
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

    await expect(cache.get('a')).rejects.toThrow('down');
    fail = false;
    await expect(cache.get('a')).resolves.toBe('ok');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('turns a synchronous throw from the loader into a rejection', async () => {
    const loader = vi.fn((): Promise<string> => {
      throw new Error('sync');
    });
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });
    await expect(cache.get('a')).rejects.toThrow('sync');
  });
});

describe('createCache: invalidate', () => {
  it('makes the next get reload the value', async () => {
    let n = 0;
    const loader = vi.fn(async () => ++n);
    const cache = createCache(loader, { ttlMs: 10_000, now: () => 0 });

    await expect(cache.get('a')).resolves.toBe(1);
    cache.invalidate('a');
    await expect(cache.get('a')).resolves.toBe(2);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('only affects the given key', async () => {
    const loader = vi.fn(async (key: string) => key);
    const cache = createCache(loader, { ttlMs: 10_000, now: () => 0 });

    await cache.get('a');
    await cache.get('b');
    cache.invalidate('a');
    await cache.get('b');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('invalidating an unknown key is harmless', () => {
    const cache = createCache(async () => 1, { ttlMs: 10, now: () => 0 });
    expect(() => cache.invalidate('nope')).not.toThrow();
  });

  it('a load started before invalidate does not give its old value to later gets', async () => {
    const { fn, pending } = controlledLoader<string>();
    const cache = createCache(fn, { ttlMs: 10_000, now: () => 0 });

    const before = cache.get('a'); // reads the old price, still in flight
    cache.invalidate('a'); // price changed
    const after = cache.get('a'); // must start a fresh load
    expect(fn).toHaveBeenCalledTimes(2);

    pending[0].resolve('old-price');
    pending[1].resolve('new-price');
    await expect(before).resolves.toBe('old-price');
    await expect(after).resolves.toBe('new-price');

    // The stale in-flight result must not have overwritten the cache.
    await expect(cache.get('a')).resolves.toBe('new-price');
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('a load finishing after invalidate is not cached', async () => {
    const { fn, pending } = controlledLoader<string>();
    const cache = createCache(fn, { ttlMs: 10_000, now: () => 0 });

    const first = cache.get('a');
    cache.invalidate('a');
    pending[0].resolve('old');
    await expect(first).resolves.toBe('old');

    const second = cache.get('a');
    expect(fn).toHaveBeenCalledTimes(2);
    pending[1].resolve('new');
    await expect(second).resolves.toBe('new');
  });

  it('a failure from a load started before invalidate does not clear a newer load', async () => {
    const { fn, pending } = controlledLoader<string>();
    const cache = createCache(fn, { ttlMs: 10_000, now: () => 0 });

    const old = cache.get('a');
    cache.invalidate('a');
    const fresh = cache.get('a');

    pending[0].reject(new Error('old failed'));
    await expect(old).rejects.toThrow('old failed');

    // The newer load is still in flight, so this must share it, not call the loader again.
    const shared = cache.get('a');
    expect(fn).toHaveBeenCalledTimes(2);
    pending[1].resolve('fresh');
    await expect(fresh).resolves.toBe('fresh');
    await expect(shared).resolves.toBe('fresh');
  });
});

describe('createCache: invalid options', () => {
  it.each([
    ['negative ttl', { ttlMs: -1 }],
    ['NaN ttl', { ttlMs: NaN }],
    ['string ttl', { ttlMs: '100' as unknown as number }],
    ['missing ttl', {} as { ttlMs: number }],
    ['non-function now', { ttlMs: 10, now: 5 as unknown as () => number }],
  ])('throws RangeError for %s', (_name, options) => {
    expect(() => createCache(async () => 1, options)).toThrow(RangeError);
  });

  it('accepts ttlMs of 0 (values are never reused after loading)', async () => {
    const loader = vi.fn(async () => 'x');
    const cache = createCache(loader, { ttlMs: 0, now: () => 0 });
    await cache.get('a');
    await cache.get('a');
    expect(loader).toHaveBeenCalledTimes(2);
  });
});

describe('createCache: timing with real promises', () => {
  it('resolves gets after the loader completes asynchronously', async () => {
    const loader = vi.fn(async (key: string) => {
      await flush();
      return key + '!';
    });
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });
    await expect(cache.get('hi')).resolves.toBe('hi!');
  });
});
