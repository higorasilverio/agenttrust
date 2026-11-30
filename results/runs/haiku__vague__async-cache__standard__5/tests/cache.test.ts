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
  const loader = async (k: string) => k;

  it.each([
    ['negative ttl', { ttlMs: -1 }],
    ['NaN ttl', { ttlMs: NaN }],
    ['string ttl', { ttlMs: '100' as unknown as number }],
    ['non-function now', { ttlMs: 10, now: 5 as unknown as () => number }],
  ])('throws RangeError for %s', (_name, options) => {
    expect(() => createCache(loader, options)).toThrow(RangeError);
  });

  it('accepts ttlMs of 0', () => {
    expect(() => createCache(loader, { ttlMs: 0 })).not.toThrow();
  });
});

describe('get and ttl', () => {
  it('returns the loaded value', async () => {
    const cache = createCache(async (k: string) => `v:${k}`, { ttlMs: 1000, now: () => 0 });
    await expect(cache.get('a')).resolves.toBe('v:a');
  });

  it('serves the cached value within ttlMs without reloading', async () => {
    const clock = fakeClock();
    const loader = vi.fn(async (k: string) => `v:${k}`);
    const cache = createCache(loader, { ttlMs: 1000, now: clock.now });

    await cache.get('a');
    clock.advance(999);
    await expect(cache.get('a')).resolves.toBe('v:a');
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('reloads once ttlMs has passed', async () => {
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
    const loader = vi.fn(async (k: string) => k.toUpperCase());
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

    await expect(cache.get('a')).resolves.toBe('A');
    await expect(cache.get('b')).resolves.toBe('B');
    await cache.get('a');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('with ttlMs 0 never serves a stored value from before', async () => {
    const clock = fakeClock();
    let n = 0;
    const cache = createCache(async () => ++n, { ttlMs: 0, now: clock.now });

    await expect(cache.get('a')).resolves.toBe(1);
    await expect(cache.get('a')).resolves.toBe(2);
  });
});

describe('concurrent requests', () => {
  it('calls the loader only once for simultaneous gets of the same key', async () => {
    const d = deferred<string>();
    const loader = vi.fn(() => d.promise);
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

    const results = Promise.all([cache.get('a'), cache.get('a'), cache.get('a')]);
    d.resolve('x');
    await expect(results).resolves.toEqual(['x', 'x', 'x']);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('does not share loads between different keys', async () => {
    const loader = vi.fn(async (k: string) => k);
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

    await Promise.all([cache.get('a'), cache.get('b')]);
    expect(loader).toHaveBeenCalledTimes(2);
  });
});

describe('loader failures', () => {
  it('passes the error to the caller', async () => {
    const err = new Error('boom');
    const cache = createCache(async () => {
      throw err;
    }, { ttlMs: 1000, now: () => 0 });

    await expect(cache.get('a')).rejects.toBe(err);
  });

  it('passes the error to concurrent callers too', async () => {
    const d = deferred<string>();
    const loader = vi.fn(() => d.promise);
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

    const p1 = cache.get('a');
    const p2 = cache.get('a');
    d.reject(new Error('down'));
    await expect(p1).rejects.toThrow('down');
    await expect(p2).rejects.toThrow('down');
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('does not keep the failure: the next get tries again', async () => {
    let calls = 0;
    const cache = createCache(async () => {
      calls++;
      if (calls === 1) throw new Error('first fails');
      return 'ok';
    }, { ttlMs: 1000, now: () => 0 });

    await expect(cache.get('a')).rejects.toThrow('first fails');
    await expect(cache.get('a')).resolves.toBe('ok');
    expect(calls).toBe(2);
  });

  it('handles a loader that throws synchronously', async () => {
    let calls = 0;
    const cache = createCache((): Promise<string> => {
      calls++;
      if (calls === 1) throw new Error('sync');
      return Promise.resolve('ok');
    }, { ttlMs: 1000, now: () => 0 });

    await expect(cache.get('a')).rejects.toThrow('sync');
    await expect(cache.get('a')).resolves.toBe('ok');
  });
});

describe('invalidate', () => {
  it('makes the next get reload the value', async () => {
    let n = 0;
    const loader = vi.fn(async () => ++n);
    const cache = createCache(loader, { ttlMs: 10_000, now: () => 0 });

    await expect(cache.get('a')).resolves.toBe(1);
    cache.invalidate('a');
    await expect(cache.get('a')).resolves.toBe(2);
  });

  it('only affects the given key', async () => {
    const loader = vi.fn(async (k: string) => k);
    const cache = createCache(loader, { ttlMs: 10_000, now: () => 0 });

    await cache.get('a');
    await cache.get('b');
    cache.invalidate('a');
    await cache.get('b');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('a get after invalidate does not join a load started before it', async () => {
    const first = deferred<string>();
    const second = deferred<string>();
    const loader = vi
      .fn<(k: string) => Promise<string>>()
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);
    const cache = createCache(loader, { ttlMs: 10_000, now: () => 0 });

    const oldRead = cache.get('a'); // read before the price change
    cache.invalidate('a');
    const newRead = cache.get('a');

    expect(loader).toHaveBeenCalledTimes(2);
    second.resolve('new price');
    await expect(newRead).resolves.toBe('new price');

    first.resolve('old price');
    await expect(oldRead).resolves.toBe('old price');
    await expect(cache.get('a')).resolves.toBe('new price');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('a slow load that finishes after invalidate does not overwrite newer data', async () => {
    const stale = deferred<string>();
    const fresh = deferred<string>();
    const loader = vi
      .fn<(k: string) => Promise<string>>()
      .mockReturnValueOnce(stale.promise)
      .mockReturnValueOnce(fresh.promise);
    const cache = createCache(loader, { ttlMs: 10_000, now: () => 0 });

    void cache.get('a');
    cache.invalidate('a');
    const freshRead = cache.get('a');
    fresh.resolve('fresh');
    await freshRead;

    // The old load now finishes last; it must not replace the cached value.
    stale.resolve('stale');
    await Promise.resolve();
    await Promise.resolve();
    await expect(cache.get('a')).resolves.toBe('fresh');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('a value read before invalidate is never returned after it', async () => {
    const d = deferred<string>();
    const loader = vi
      .fn<(k: string) => Promise<string>>()
      .mockReturnValueOnce(d.promise)
      .mockResolvedValueOnce('after change');
    const cache = createCache(loader, { ttlMs: 10_000, now: () => 0 });

    const pendingRead = cache.get('a');
    cache.invalidate('a');
    d.resolve('before change');
    await pendingRead;

    await expect(cache.get('a')).resolves.toBe('after change');
  });
});
