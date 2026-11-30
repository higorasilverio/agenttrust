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

function deferredLoader<T>() {
  const pending: { key: string; resolve: (v: T) => void; reject: (e: unknown) => void }[] = [];
  const loader = vi.fn(
    (key: string) =>
      new Promise<T>((resolve, reject) => {
        pending.push({ key, resolve, reject });
      }),
  );
  return { loader, pending };
}

describe('option validation', () => {
  const loader = async () => 'x';

  it.each([
    ['negative', -1],
    ['NaN', Number.NaN],
  ])('throws RangeError for a %s ttlMs', (_label, ttlMs) => {
    expect(() => createCache(loader, { ttlMs })).toThrow(RangeError);
  });

  it('accepts a ttlMs of 0', () => {
    expect(() => createCache(loader, { ttlMs: 0 })).not.toThrow();
  });
});

describe('invalidate', () => {
  it('makes the next get load a fresh value', async () => {
    let price = 10;
    const loader = vi.fn(async () => price);
    const cache = createCache(loader, { ttlMs: 60_000 });

    await expect(cache.get('apple')).resolves.toBe(10);
    price = 12;
    cache.invalidate('apple');

    await expect(cache.get('apple')).resolves.toBe(12);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('does not let a get started after invalidate join a load that began before it', async () => {
    const { loader, pending } = deferredLoader<number>();
    const cache = createCache(loader, { ttlMs: 60_000 });

    const oldRead = cache.get('apple'); // reads price 10 (still in flight)
    cache.invalidate('apple'); // price changed
    const newRead = cache.get('apple');

    expect(loader).toHaveBeenCalledTimes(2);
    pending[1].resolve(12);
    pending[0].resolve(10);

    await expect(newRead).resolves.toBe(12);
    await oldRead;
  });

  it('does not cache a value read before invalidate when that read finishes later', async () => {
    const { loader, pending } = deferredLoader<number>();
    const cache = createCache(loader, { ttlMs: 60_000 });

    const oldRead = cache.get('apple');
    cache.invalidate('apple');
    pending[0].resolve(10); // stale value lands after the change
    await oldRead;

    const later = cache.get('apple');
    expect(loader).toHaveBeenCalledTimes(2);
    pending[1].resolve(12);
    await expect(later).resolves.toBe(12);
  });

  it('only affects the given key', async () => {
    const loader = vi.fn(async (key: string) => `price:${key}`);
    const cache = createCache(loader, { ttlMs: 60_000 });

    await cache.get('apple');
    await cache.get('pear');
    cache.invalidate('apple');
    await cache.get('pear');

    expect(loader).toHaveBeenCalledTimes(2);
  });
});

describe('loader errors', () => {
  it('gives the loader error to the caller', async () => {
    const boom = new Error('pricing down');
    const cache = createCache(async () => {
      throw boom;
    }, { ttlMs: 1000 });

    await expect(cache.get('apple')).rejects.toBe(boom);
  });

  it('does not keep the failure: the next get calls the loader again', async () => {
    const boom = new Error('pricing down');
    const loader = vi
      .fn<(key: string) => Promise<string>>()
      .mockRejectedValueOnce(boom)
      .mockResolvedValueOnce('42');
    const cache = createCache(loader, { ttlMs: 1000 });

    await expect(cache.get('apple')).rejects.toBe(boom);
    await expect(cache.get('apple')).resolves.toBe('42');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('does not keep the failure when the loader throws synchronously', async () => {
    const boom = new Error('pricing down');
    let calls = 0;
    const loader = (): Promise<string> => {
      calls++;
      if (calls === 1) throw boom;
      return Promise.resolve('42');
    };
    const cache = createCache(loader, { ttlMs: 1000 });

    await expect(cache.get('apple')).rejects.toBe(boom);
    await expect(cache.get('apple')).resolves.toBe('42');
    expect(calls).toBe(2);
  });

  it('gives the same error to all overlapping callers', async () => {
    const boom = new Error('pricing down');
    const loader = vi.fn(async () => {
      await Promise.resolve();
      throw boom;
    });
    const cache = createCache(loader, { ttlMs: 1000 });

    const results = await Promise.allSettled([cache.get('apple'), cache.get('apple')]);
    expect(results).toEqual([
      { status: 'rejected', reason: boom },
      { status: 'rejected', reason: boom },
    ]);
    expect(loader).toHaveBeenCalledTimes(1);
  });
});

describe('concurrent requests', () => {
  it('calls the loader only once when many gets for the same key overlap', async () => {
    let resolveLoad!: (v: string) => void;
    const loader = vi.fn(
      () =>
        new Promise<string>((resolve) => {
          resolveLoad = resolve;
        }),
    );
    const cache = createCache(loader, { ttlMs: 1000 });

    const a = cache.get('apple');
    const b = cache.get('apple');
    const c = cache.get('apple');
    resolveLoad('42');

    await expect(Promise.all([a, b, c])).resolves.toEqual(['42', '42', '42']);
    expect(loader).toHaveBeenCalledTimes(1);
  });
});

describe('get and ttl', () => {
  it('returns the value produced by the loader', async () => {
    const loader = vi.fn(async (key: string) => `price:${key}`);
    const cache = createCache(loader, { ttlMs: 1000 });

    await expect(cache.get('apple')).resolves.toBe('price:apple');
  });

  it('serves a repeated key from memory without calling the loader again', async () => {
    const clock = fakeClock();
    const loader = vi.fn(async (key: string) => `price:${key}`);
    const cache = createCache(loader, { ttlMs: 1000, now: clock.now });

    await cache.get('apple');
    clock.advance(999);
    await expect(cache.get('apple')).resolves.toBe('price:apple');

    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('loads again once ttlMs has passed', async () => {
    const clock = fakeClock();
    let n = 0;
    const loader = vi.fn(async () => `v${++n}`);
    const cache = createCache(loader, { ttlMs: 1000, now: clock.now });

    await expect(cache.get('k')).resolves.toBe('v1');
    clock.advance(1000);
    await expect(cache.get('k')).resolves.toBe('v2');

    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('keeps separate entries per key', async () => {
    const loader = vi.fn(async (key: string) => `price:${key}`);
    const cache = createCache(loader, { ttlMs: 1000 });

    await expect(cache.get('a')).resolves.toBe('price:a');
    await expect(cache.get('b')).resolves.toBe('price:b');
    expect(loader).toHaveBeenCalledTimes(2);
  });
});
