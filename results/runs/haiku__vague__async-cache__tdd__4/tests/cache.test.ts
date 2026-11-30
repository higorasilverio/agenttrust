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

describe('single-flight loading', () => {
  it('calls the loader only once for concurrent gets of the same key', async () => {
    const gate = deferred<string>();
    const loader = vi.fn(() => gate.promise);
    const cache = createCache(loader, { ttlMs: 1000 });

    const calls = Promise.all([cache.get('k'), cache.get('k'), cache.get('k')]);
    gate.resolve('v');

    await expect(calls).resolves.toEqual(['v', 'v', 'v']);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('does not share a load between different keys', async () => {
    const loader = vi.fn(async (key: string) => key);
    const cache = createCache(loader, { ttlMs: 1000 });

    await Promise.all([cache.get('a'), cache.get('b')]);
    expect(loader).toHaveBeenCalledTimes(2);
  });
});

describe('option validation', () => {
  const loader = async () => 1;

  it.each([
    ['negative ttlMs', -1],
    ['NaN ttlMs', Number.NaN],
    ['-Infinity ttlMs', Number.NEGATIVE_INFINITY],
  ])('throws RangeError for %s', (_label, ttlMs) => {
    expect(() => createCache(loader, { ttlMs })).toThrow(RangeError);
  });

  it('throws RangeError when now is not a function', () => {
    expect(() =>
      createCache(loader, { ttlMs: 1000, now: 'soon' as unknown as () => number }),
    ).toThrow(RangeError);
  });

  it('accepts ttlMs of 0 and Infinity', () => {
    expect(() => createCache(loader, { ttlMs: 0 })).not.toThrow();
    expect(() => createCache(loader, { ttlMs: Number.POSITIVE_INFINITY })).not.toThrow();
  });
});

describe('invalidate', () => {
  it('makes the next get load a new value', async () => {
    let price = 10;
    const loader = vi.fn(async () => price);
    const cache = createCache(loader, { ttlMs: 60_000 });

    await expect(cache.get('k')).resolves.toBe(10);
    price = 12;
    cache.invalidate('k');
    await expect(cache.get('k')).resolves.toBe(12);
  });

  it('does not store a load that was in flight when invalidate ran', async () => {
    const oldLoad = deferred<number>();
    const loader = vi
      .fn<(key: string) => Promise<number>>()
      .mockReturnValueOnce(oldLoad.promise)
      .mockResolvedValueOnce(12);
    const cache = createCache(loader, { ttlMs: 60_000 });

    const before = cache.get('k'); // reads the old price
    cache.invalidate('k');
    oldLoad.resolve(10); // old read finishes after the change
    await expect(before).resolves.toBe(10); // the caller that asked before the change may keep it

    await expect(cache.get('k')).resolves.toBe(12);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('does not let a get after invalidate join a load that started before it', async () => {
    const oldLoad = deferred<number>();
    const loader = vi
      .fn<(key: string) => Promise<number>>()
      .mockReturnValueOnce(oldLoad.promise)
      .mockResolvedValueOnce(12);
    const cache = createCache(loader, { ttlMs: 60_000 });

    void cache.get('k');
    cache.invalidate('k');
    const after = cache.get('k');

    await expect(after).resolves.toBe(12);
    expect(loader).toHaveBeenCalledTimes(2);
    oldLoad.resolve(10);
  });
});

describe('loader failures', () => {
  it('passes the loader error to the caller', async () => {
    const boom = new Error('pricing down');
    const cache = createCache(async () => {
      throw boom;
    }, { ttlMs: 1000 });

    await expect(cache.get('k')).rejects.toBe(boom);
  });

  it('does not keep a failure: the next get calls the loader again', async () => {
    const boom = new Error('pricing down');
    const loader = vi
      .fn<(key: string) => Promise<string>>()
      .mockRejectedValueOnce(boom)
      .mockResolvedValueOnce('ok');
    const cache = createCache(loader, { ttlMs: 1000 });

    await expect(cache.get('k')).rejects.toBe(boom);
    await expect(cache.get('k')).resolves.toBe('ok');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('gives the same error to concurrent callers of a failing load, then retries', async () => {
    const boom = new Error('pricing down');
    const gate = deferred<string>();
    const loader = vi
      .fn<(key: string) => Promise<string>>()
      .mockReturnValueOnce(gate.promise)
      .mockResolvedValueOnce('ok');
    const cache = createCache(loader, { ttlMs: 1000 });

    const first = Promise.allSettled([cache.get('k'), cache.get('k')]);
    gate.reject(boom);
    await expect(first).resolves.toEqual([
      { status: 'rejected', reason: boom },
      { status: 'rejected', reason: boom },
    ]);
    expect(loader).toHaveBeenCalledTimes(1);

    await expect(cache.get('k')).resolves.toBe('ok');
    expect(loader).toHaveBeenCalledTimes(2);
  });
});

describe('TTL caching', () => {
  it('returns the value produced by the loader', async () => {
    const loader = vi.fn(async (key: string) => `price:${key}`);
    const cache = createCache(loader, { ttlMs: 1000 });

    await expect(cache.get('apple')).resolves.toBe('price:apple');
    expect(loader).toHaveBeenCalledTimes(1);
    expect(loader).toHaveBeenCalledWith('apple');
  });

  it('serves a repeated get from the cache while the value is within ttlMs', async () => {
    const clock = fakeClock();
    const loader = vi.fn(async () => 42);
    const cache = createCache(loader, { ttlMs: 1000, now: clock.now });

    await cache.get('k');
    clock.advance(999);
    await expect(cache.get('k')).resolves.toBe(42);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('loads again once ttlMs has passed', async () => {
    const clock = fakeClock();
    let n = 0;
    const loader = vi.fn(async () => ++n);
    const cache = createCache(loader, { ttlMs: 1000, now: clock.now });

    await expect(cache.get('k')).resolves.toBe(1);
    clock.advance(1000);
    await expect(cache.get('k')).resolves.toBe(2);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('keeps separate entries per key', async () => {
    const loader = vi.fn(async (key: string) => key.toUpperCase());
    const cache = createCache(loader, { ttlMs: 1000 });

    await expect(cache.get('a')).resolves.toBe('A');
    await expect(cache.get('b')).resolves.toBe('B');
    await expect(cache.get('a')).resolves.toBe('A');
    expect(loader).toHaveBeenCalledTimes(2);
  });
});
