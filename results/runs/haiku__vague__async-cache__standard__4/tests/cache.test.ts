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

describe('createCache', () => {
  it('returns the loaded value and does not reload within ttl', async () => {
    const clock = fakeClock();
    const loader = vi.fn(async (key: string) => `price:${key}`);
    const cache = createCache(loader, { ttlMs: 1000, now: clock.now });

    expect(await cache.get('a')).toBe('price:a');
    clock.advance(999);
    expect(await cache.get('a')).toBe('price:a');
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('reloads after ttlMs has passed', async () => {
    const clock = fakeClock();
    let n = 0;
    const loader = vi.fn(async () => ++n);
    const cache = createCache(loader, { ttlMs: 1000, now: clock.now });

    expect(await cache.get('a')).toBe(1);
    clock.advance(1000);
    expect(await cache.get('a')).toBe(2);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('keeps keys separate', async () => {
    const loader = vi.fn(async (key: string) => key.toUpperCase());
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

    expect(await cache.get('a')).toBe('A');
    expect(await cache.get('b')).toBe('B');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('calls the loader only once for concurrent requests of the same key', async () => {
    const d = deferred<number>();
    const loader = vi.fn(() => d.promise);
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

    const results = Promise.all([cache.get('a'), cache.get('a'), cache.get('a')]);
    d.resolve(42);
    expect(await results).toEqual([42, 42, 42]);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('shares a failing load among concurrent callers and does not keep the failure', async () => {
    const boom = new Error('boom');
    const loader = vi
      .fn<(key: string) => Promise<number>>()
      .mockRejectedValueOnce(boom)
      .mockResolvedValueOnce(7);
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

    const first = cache.get('a');
    const second = cache.get('a');
    await expect(first).rejects.toBe(boom);
    await expect(second).rejects.toBe(boom);
    expect(loader).toHaveBeenCalledTimes(1);

    expect(await cache.get('a')).toBe(7);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('turns a synchronous throw from the loader into a rejection', async () => {
    const loader = vi.fn((): Promise<number> => {
      throw new Error('sync');
    });
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });
    await expect(cache.get('a')).rejects.toThrow('sync');
  });

  it('invalidate forces the next get to reload', async () => {
    let n = 0;
    const loader = vi.fn(async () => ++n);
    const cache = createCache(loader, { ttlMs: 10_000, now: () => 0 });

    expect(await cache.get('a')).toBe(1);
    cache.invalidate('a');
    expect(await cache.get('a')).toBe(2);
  });

  it('invalidate of an unknown key is a no-op', async () => {
    const loader = vi.fn(async () => 1);
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });
    expect(() => cache.invalidate('nope')).not.toThrow();
    expect(await cache.get('nope')).toBe(1);
  });

  it('a load started before invalidate never stores its old value', async () => {
    const first = deferred<string>();
    const loader = vi
      .fn<(key: string) => Promise<string>>()
      .mockReturnValueOnce(first.promise)
      .mockResolvedValueOnce('new');
    const cache = createCache(loader, { ttlMs: 10_000, now: () => 0 });

    const oldRead = cache.get('a');
    cache.invalidate('a');
    const newRead = cache.get('a');
    await Promise.resolve();
    expect(loader).toHaveBeenCalledTimes(2);

    first.resolve('old');
    expect(await oldRead).toBe('old');
    expect(await newRead).toBe('new');
    // The stale load must not have overwritten the fresh value.
    expect(await cache.get('a')).toBe('new');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('get after invalidate does not join a load started before the change', async () => {
    const first = deferred<string>();
    const loader = vi
      .fn<(key: string) => Promise<string>>()
      .mockReturnValueOnce(first.promise)
      .mockResolvedValueOnce('fresh');
    const cache = createCache(loader, { ttlMs: 10_000, now: () => 0 });

    void cache.get('a');
    cache.invalidate('a');
    const p = cache.get('a');
    first.resolve('stale');
    expect(await p).toBe('fresh');
  });

  it('a load that fails after invalidate does not poison later gets', async () => {
    const first = deferred<string>();
    const loader = vi
      .fn<(key: string) => Promise<string>>()
      .mockReturnValueOnce(first.promise)
      .mockResolvedValueOnce('ok');
    const cache = createCache(loader, { ttlMs: 10_000, now: () => 0 });

    const old = cache.get('a');
    cache.invalidate('a');
    first.reject(new Error('late'));
    await expect(old).rejects.toThrow('late');
    expect(await cache.get('a')).toBe('ok');
  });

  it('throws RangeError for invalid ttlMs', () => {
    const loader = async () => 1;
    expect(() => createCache(loader, { ttlMs: -1 })).toThrow(RangeError);
    expect(() => createCache(loader, { ttlMs: NaN })).toThrow(RangeError);
  });

  it('accepts ttlMs of 0 (value is never reused)', async () => {
    const clock = fakeClock();
    const loader = vi.fn(async () => 'x');
    const cache = createCache(loader, { ttlMs: 0, now: clock.now });
    await cache.get('a');
    await cache.get('a');
    expect(loader).toHaveBeenCalledTimes(2);
  });
});
