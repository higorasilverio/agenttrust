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

function fakeClock(start = 0) {
  let t = start;
  return {
    now: () => t,
    advance: (ms: number) => {
      t += ms;
    },
  };
}

describe('createCache options validation', () => {
  it('throws RangeError for negative ttlMs', () => {
    expect(() => createCache(async () => 1, { ttlMs: -1 })).toThrow(RangeError);
  });

  it('throws RangeError for NaN ttlMs', () => {
    expect(() => createCache(async () => 1, { ttlMs: NaN })).toThrow(RangeError);
  });

  it('accepts ttlMs of 0 and Infinity', () => {
    expect(() => createCache(async () => 1, { ttlMs: 0 })).not.toThrow();
    expect(() => createCache(async () => 1, { ttlMs: Infinity })).not.toThrow();
  });
});

describe('get', () => {
  it('returns the loaded value', async () => {
    const cache = createCache(async (key: string) => `value:${key}`, { ttlMs: 1000 });
    await expect(cache.get('a')).resolves.toBe('value:a');
  });

  it('serves repeated gets from cache within ttlMs', async () => {
    const clock = fakeClock();
    const loader = vi.fn(async () => 42);
    const cache = createCache(loader, { ttlMs: 1000, now: clock.now });

    await cache.get('k');
    clock.advance(999);
    await expect(cache.get('k')).resolves.toBe(42);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('reloads after ttlMs has passed', async () => {
    const clock = fakeClock();
    let n = 0;
    const loader = vi.fn(async () => ++n);
    const cache = createCache(loader, { ttlMs: 1000, now: clock.now });

    await expect(cache.get('k')).resolves.toBe(1);
    clock.advance(1000);
    await expect(cache.get('k')).resolves.toBe(2);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('keeps keys separate', async () => {
    const loader = vi.fn(async (key: string) => key.toUpperCase());
    const cache = createCache(loader, { ttlMs: 1000 });

    await expect(cache.get('a')).resolves.toBe('A');
    await expect(cache.get('b')).resolves.toBe('B');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('calls the loader only once for concurrent gets of the same key', async () => {
    const d = deferred<string>();
    const loader = vi.fn(() => d.promise);
    const cache = createCache(loader, { ttlMs: 1000 });

    const p1 = cache.get('k');
    const p2 = cache.get('k');
    const p3 = cache.get('k');
    expect(loader).toHaveBeenCalledTimes(1);

    d.resolve('v');
    await expect(Promise.all([p1, p2, p3])).resolves.toEqual(['v', 'v', 'v']);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('propagates loader errors to callers', async () => {
    const err = new Error('boom');
    const cache = createCache(async () => {
      throw err;
    }, { ttlMs: 1000 });

    await expect(cache.get('k')).rejects.toBe(err);
  });

  it('shares a failing in-flight load among concurrent callers', async () => {
    const d = deferred<number>();
    const loader = vi.fn(() => d.promise);
    const cache = createCache(loader, { ttlMs: 1000 });

    const p1 = cache.get('k');
    const p2 = cache.get('k');
    d.reject(new Error('fail'));

    await expect(p1).rejects.toThrow('fail');
    await expect(p2).rejects.toThrow('fail');
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('does not keep failures: the next get retries', async () => {
    let calls = 0;
    const loader = vi.fn(async () => {
      calls++;
      if (calls === 1) throw new Error('first fails');
      return 'ok';
    });
    const cache = createCache(loader, { ttlMs: 1000 });

    await expect(cache.get('k')).rejects.toThrow('first fails');
    await expect(cache.get('k')).resolves.toBe('ok');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('handles a loader that throws synchronously', async () => {
    const cache = createCache((() => {
      throw new Error('sync');
    }) as unknown as (key: string) => Promise<number>, { ttlMs: 1000 });

    await expect(cache.get('k')).rejects.toThrow('sync');
  });
});

describe('invalidate', () => {
  it('forces the next get to reload', async () => {
    let n = 0;
    const loader = vi.fn(async () => ++n);
    const cache = createCache(loader, { ttlMs: 60_000 });

    await expect(cache.get('k')).resolves.toBe(1);
    cache.invalidate('k');
    await expect(cache.get('k')).resolves.toBe(2);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('only affects the given key', async () => {
    const loader = vi.fn(async (key: string) => key);
    const cache = createCache(loader, { ttlMs: 60_000 });

    await cache.get('a');
    await cache.get('b');
    cache.invalidate('a');
    await cache.get('b');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('a get after invalidate never returns a value read before the change', async () => {
    const first = deferred<string>();
    const second = deferred<string>();
    const loader = vi
      .fn<(key: string) => Promise<string>>()
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);
    const cache = createCache(loader, { ttlMs: 60_000 });

    // A load starts before the price changes.
    const old = cache.get('price');
    cache.invalidate('price');

    // A get after invalidate must not join the old load.
    const fresh = cache.get('price');
    expect(loader).toHaveBeenCalledTimes(2);

    // The old load finishes late with the stale price.
    first.resolve('OLD');
    second.resolve('NEW');

    await expect(old).resolves.toBe('OLD');
    await expect(fresh).resolves.toBe('NEW');
    await expect(cache.get('price')).resolves.toBe('NEW');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('a stale in-flight result is not stored after invalidate', async () => {
    const first = deferred<string>();
    const loader = vi
      .fn<(key: string) => Promise<string>>()
      .mockReturnValueOnce(first.promise)
      .mockResolvedValueOnce('NEW');
    const cache = createCache(loader, { ttlMs: 60_000 });

    const old = cache.get('k');
    cache.invalidate('k');
    first.resolve('OLD');
    await old;

    // The stale result must not be cached; the next get reloads.
    await expect(cache.get('k')).resolves.toBe('NEW');
    expect(loader).toHaveBeenCalledTimes(2);
  });
});
