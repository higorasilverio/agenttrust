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

describe('get', () => {
  it('returns the value produced by the loader', async () => {
    const loader = vi.fn(async (key: string) => `price:${key}`);
    const cache = createCache(loader, { ttlMs: 1000 });

    await expect(cache.get('apple')).resolves.toBe('price:apple');
  });

  it('serves a repeated get from cache without calling the loader again', async () => {
    const clock = fakeClock();
    const loader = vi.fn(async (key: string) => `price:${key}`);
    const cache = createCache(loader, { ttlMs: 1000, now: clock.now });

    await cache.get('apple');
    clock.advance(500);
    await expect(cache.get('apple')).resolves.toBe('price:apple');

    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('reloads the value once ttlMs has passed', async () => {
    const clock = fakeClock();
    let n = 0;
    const loader = vi.fn(async () => `v${++n}`);
    const cache = createCache(loader, { ttlMs: 1000, now: clock.now });

    await expect(cache.get('k')).resolves.toBe('v1');
    clock.advance(1000);
    await expect(cache.get('k')).resolves.toBe('v2');

    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('keeps separate values for different keys', async () => {
    const loader = vi.fn(async (key: string) => `price:${key}`);
    const cache = createCache(loader, { ttlMs: 1000 });

    await expect(cache.get('a')).resolves.toBe('price:a');
    await expect(cache.get('b')).resolves.toBe('price:b');
    expect(loader).toHaveBeenCalledTimes(2);
  });
});

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('concurrent gets', () => {
  it('calls the loader only once for simultaneous requests for the same key', async () => {
    const d = deferred<string>();
    const loader = vi.fn(() => d.promise);
    const cache = createCache(loader, { ttlMs: 1000 });

    const a = cache.get('apple');
    const b = cache.get('apple');
    const c = cache.get('apple');
    d.resolve('1.20');

    await expect(Promise.all([a, b, c])).resolves.toEqual(['1.20', '1.20', '1.20']);
    expect(loader).toHaveBeenCalledTimes(1);
  });
});

describe('invalidate', () => {
  it('makes the next get load the value again', async () => {
    let n = 0;
    const cache = createCache(async () => `v${++n}`, { ttlMs: 100_000 });

    await expect(cache.get('apple')).resolves.toBe('v1');
    cache.invalidate('apple');
    await expect(cache.get('apple')).resolves.toBe('v2');
  });

  it('only affects the given key', async () => {
    const loader = vi.fn(async (key: string) => `price:${key}`);
    const cache = createCache(loader, { ttlMs: 100_000 });

    await cache.get('a');
    await cache.get('b');
    cache.invalidate('a');
    await cache.get('b');

    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('never returns a value read before the change, even if that read is still in flight', async () => {
    const old = deferred<string>();
    const fresh = deferred<string>();
    const loader = vi.fn().mockReturnValueOnce(old.promise).mockReturnValueOnce(fresh.promise);
    const cache = createCache(loader, { ttlMs: 100_000 });

    const before = cache.get('apple'); // read started before the price change
    cache.invalidate('apple');
    const after = cache.get('apple'); // must not join the old read

    expect(loader).toHaveBeenCalledTimes(2);

    fresh.resolve('2.00');
    await expect(after).resolves.toBe('2.00');

    old.resolve('1.00'); // old read finishes late
    await expect(before).resolves.toBe('1.00');

    // the late old result must not replace the fresh value in the cache
    await expect(cache.get('apple')).resolves.toBe('2.00');
    expect(loader).toHaveBeenCalledTimes(2);
  });
});

describe('option validation', () => {
  const loader = async () => 'v';

  it.each([
    ['negative ttlMs', { ttlMs: -1 }],
    ['NaN ttlMs', { ttlMs: NaN }],
    ['non-number ttlMs', { ttlMs: '1000' as unknown as number }],
    ['missing ttlMs', {} as { ttlMs: number }],
    ['non-function now', { ttlMs: 1000, now: 42 as unknown as () => number }],
  ])('throws RangeError for %s', (_label, options) => {
    expect(() => createCache(loader, options)).toThrow(RangeError);
  });

  it('accepts a ttlMs of 0', () => {
    expect(() => createCache(loader, { ttlMs: 0 })).not.toThrow();
  });
});

describe('loader failures', () => {
  it('gives the error to the caller', async () => {
    const boom = new Error('pricing down');
    const cache = createCache(async () => {
      throw boom;
    }, { ttlMs: 1000 });

    await expect(cache.get('apple')).rejects.toBe(boom);
  });

  it('gives the error to every concurrent caller', async () => {
    const boom = new Error('pricing down');
    const d = deferred<string>();
    const cache = createCache(() => d.promise, { ttlMs: 1000 });

    const a = cache.get('apple');
    const b = cache.get('apple');
    d.reject(boom);

    await expect(a).rejects.toBe(boom);
    await expect(b).rejects.toBe(boom);
  });

  it('does not keep the failure: the next get calls the loader again', async () => {
    let calls = 0;
    const cache = createCache(async () => {
      calls++;
      if (calls === 1) throw new Error('first try fails');
      return 'ok';
    }, { ttlMs: 1000 });

    await expect(cache.get('apple')).rejects.toThrow('first try fails');
    await expect(cache.get('apple')).resolves.toBe('ok');
    expect(calls).toBe(2);
  });
});
