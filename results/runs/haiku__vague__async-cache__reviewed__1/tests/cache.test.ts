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

describe('createCache options validation', () => {
  const loader = async (key: string) => key;

  it('throws RangeError for negative or NaN ttlMs', () => {
    expect(() => createCache(loader, { ttlMs: -1 })).toThrow(RangeError);
    expect(() => createCache(loader, { ttlMs: NaN })).toThrow(RangeError);
  });

  it('throws RangeError for non-function now', () => {
    expect(() => createCache(loader, { ttlMs: 10, now: 5 as unknown as () => number })).toThrow(
      RangeError,
    );
  });

  it('accepts ttlMs of 0', () => {
    expect(() => createCache(loader, { ttlMs: 0 })).not.toThrow();
  });
});

describe('get', () => {
  it('returns the loaded value', async () => {
    const cache = createCache(async (k: string) => `v:${k}`, { ttlMs: 100 });
    await expect(cache.get('a')).resolves.toBe('v:a');
  });

  it('serves the cached value within ttlMs without reloading', async () => {
    const clock = fakeClock();
    const loader = vi.fn(async (k: string) => `v:${k}`);
    const cache = createCache(loader, { ttlMs: 100, now: clock.now });

    await cache.get('a');
    clock.advance(99);
    await expect(cache.get('a')).resolves.toBe('v:a');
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

  it('ttlMs 0 never serves a cached value', async () => {
    const loader = vi.fn(async () => 'x');
    const cache = createCache(loader, { ttlMs: 0, now: () => 0 });
    await cache.get('a');
    await cache.get('a');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('keeps keys separate', async () => {
    const loader = vi.fn(async (k: string) => k.toUpperCase());
    const cache = createCache(loader, { ttlMs: 100, now: () => 0 });
    await expect(cache.get('a')).resolves.toBe('A');
    await expect(cache.get('b')).resolves.toBe('B');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('calls the loader only once for concurrent requests for the same key', async () => {
    const d = deferred<string>();
    const loader = vi.fn(() => d.promise);
    const cache = createCache(loader, { ttlMs: 100, now: () => 0 });

    const calls = [cache.get('a'), cache.get('a'), cache.get('a')];
    expect(loader).toHaveBeenCalledTimes(1);
    d.resolve('ok');
    await expect(Promise.all(calls)).resolves.toEqual(['ok', 'ok', 'ok']);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('propagates loader errors to all waiting callers', async () => {
    const d = deferred<string>();
    const cache = createCache(() => d.promise, { ttlMs: 100, now: () => 0 });
    const a = cache.get('a');
    const b = cache.get('a');
    const err = new Error('boom');
    d.reject(err);
    await expect(a).rejects.toBe(err);
    await expect(b).rejects.toBe(err);
  });

  it('does not keep a failure: the next get tries again', async () => {
    let calls = 0;
    const loader = vi.fn(async () => {
      calls++;
      if (calls === 1) throw new Error('fail once');
      return 'recovered';
    });
    const cache = createCache(loader, { ttlMs: 100, now: () => 0 });

    await expect(cache.get('a')).rejects.toThrow('fail once');
    await expect(cache.get('a')).resolves.toBe('recovered');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('turns a synchronous throw from the loader into a rejection', async () => {
    const cache = createCache(
      () => {
        throw new Error('sync');
      },
      { ttlMs: 100, now: () => 0 },
    );
    await expect(cache.get('a')).rejects.toThrow('sync');
  });
});

describe('invalidate', () => {
  it('makes the next get reload the value', async () => {
    let n = 0;
    const loader = vi.fn(async () => ++n);
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

    await expect(cache.get('a')).resolves.toBe(1);
    cache.invalidate('a');
    await expect(cache.get('a')).resolves.toBe(2);
  });

  it('only affects the given key', async () => {
    const loader = vi.fn(async (k: string) => k);
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });
    await cache.get('a');
    await cache.get('b');
    cache.invalidate('a');
    await cache.get('b');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('a get started after invalidate never receives a value read before the change', async () => {
    const first = deferred<string>();
    const second = deferred<string>();
    const loader = vi
      .fn<(k: string) => Promise<string>>()
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

    // A load starts before the price changes.
    const oldRead = cache.get('a');
    cache.invalidate('a');

    // A get after the change must not join the old load.
    const newRead = cache.get('a');
    expect(loader).toHaveBeenCalledTimes(2);

    // The old load finishes late with the stale price.
    first.resolve('old price');
    await expect(oldRead).resolves.toBe('old price');

    second.resolve('new price');
    await expect(newRead).resolves.toBe('new price');

    // The stale result was not stored: the cache now holds the new value.
    await expect(cache.get('a')).resolves.toBe('new price');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('a stale in-flight result is not stored even if it resolves after a fresh load', async () => {
    const first = deferred<string>();
    const second = deferred<string>();
    const loader = vi
      .fn<(k: string) => Promise<string>>()
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

    void cache.get('a');
    cache.invalidate('a');
    const fresh = cache.get('a');
    second.resolve('fresh');
    await fresh;
    first.resolve('stale');
    await Promise.resolve();
    await Promise.resolve();

    await expect(cache.get('a')).resolves.toBe('fresh');
    expect(loader).toHaveBeenCalledTimes(2);
  });
});
