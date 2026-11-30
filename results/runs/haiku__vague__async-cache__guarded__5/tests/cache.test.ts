import { describe, expect, test, vi } from 'vitest';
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

function clock(start = 0) {
  let t = start;
  return {
    now: () => t,
    set: (v: number) => {
      t = v;
    },
    advance: (ms: number) => {
      t += ms;
    },
  };
}

describe('get and TTL', () => {
  // REQ: get(key) gives the loaded value.
  test('get returns the value from the loader', async () => {
    const cache = createCache(async (k: string) => `value of ${k}`, { ttlMs: 1000, now: () => 0 });
    await expect(cache.get('a')).resolves.toBe('value of a');
  });

  // REQ: the value is kept for ttlMs.
  test('value is served from cache while younger than ttlMs', async () => {
    const c = clock(0);
    const loader = vi.fn(async (k: string) => `v:${k}`);
    const cache = createCache(loader, { ttlMs: 1000, now: c.now });

    await cache.get('a');
    c.set(999);
    await expect(cache.get('a')).resolves.toBe('v:a');
    expect(loader).toHaveBeenCalledTimes(1);
  });

  // REQ: after ttlMs the value is too old and must be loaded again.
  test('value is loaded again once ttlMs has passed', async () => {
    const c = clock(0);
    const loader = vi.fn(async (k: string) => `v:${k}`);
    const cache = createCache(loader, { ttlMs: 1000, now: c.now });

    await cache.get('a');
    c.set(1000);
    await cache.get('a');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  // REQ: keys are cached independently.
  test('different keys are loaded and cached separately', async () => {
    const loader = vi.fn(async (k: string) => `v:${k}`);
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

    await expect(cache.get('a')).resolves.toBe('v:a');
    await expect(cache.get('b')).resolves.toBe('v:b');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  // Default clock is used when `now` is omitted (ttlMs 0 means it is never fresh).
  test('default clock is used when now is omitted', async () => {
    const loader = vi.fn(async (k: string) => `v:${k}`);
    const cache = createCache(loader, { ttlMs: 0 });
    await cache.get('a');
    await cache.get('a');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  test('ttlMs of Infinity never expires', async () => {
    const c = clock(0);
    const loader = vi.fn(async (k: string) => `v:${k}`);
    const cache = createCache(loader, { ttlMs: Infinity, now: c.now });
    await cache.get('a');
    c.set(1e15);
    await cache.get('a');
    expect(loader).toHaveBeenCalledTimes(1);
  });
});

describe('deduplication of concurrent loads', () => {
  // REQ: many simultaneous requests for the same key call the loader only once.
  test('concurrent gets for one key call the loader once and share the result', async () => {
    const d = deferred<string>();
    const loader = vi.fn(() => d.promise);
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

    const results = Promise.all([cache.get('a'), cache.get('a'), cache.get('a')]);
    d.resolve('price');
    await expect(results).resolves.toEqual(['price', 'price', 'price']);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  test('concurrent gets for different keys are not merged', async () => {
    const loader = vi.fn(async (k: string) => `v:${k}`);
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });
    await Promise.all([cache.get('a'), cache.get('b')]);
    expect(loader).toHaveBeenCalledTimes(2);
  });
});

describe('loader failures', () => {
  // REQ: if the loader fails, the callers get the error.
  test('callers receive the loader error', async () => {
    const err = new Error('boom');
    const cache = createCache(async () => {
      throw err;
    }, { ttlMs: 1000, now: () => 0 });
    await expect(cache.get('a')).rejects.toBe(err);
  });

  test('all callers sharing a failing load receive the error', async () => {
    const d = deferred<string>();
    const err = new Error('boom');
    const loader = vi.fn(() => d.promise);
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

    const a = cache.get('a');
    const b = cache.get('a');
    d.reject(err);
    await expect(a).rejects.toBe(err);
    await expect(b).rejects.toBe(err);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  // REQ: the failure is not kept; the next get tries again.
  test('next get after a failure calls the loader again', async () => {
    const loader = vi
      .fn<(k: string) => Promise<string>>()
      .mockRejectedValueOnce(new Error('down'))
      .mockResolvedValueOnce('ok');
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

    await expect(cache.get('a')).rejects.toThrow('down');
    await expect(cache.get('a')).resolves.toBe('ok');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  test('a synchronous throw from the loader is reported as a rejection', async () => {
    const err = new Error('sync');
    const cache = createCache(
      (() => {
        throw err;
      }) as unknown as (k: string) => Promise<string>,
      { ttlMs: 1000, now: () => 0 },
    );
    await expect(cache.get('a')).rejects.toBe(err);
  });
});

describe('invalidate', () => {
  // REQ: after invalidate, the value is loaded again.
  test('get after invalidate reloads the value', async () => {
    const loader = vi.fn(async (k: string) => `v:${k}`);
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });
    await cache.get('a');
    cache.invalidate('a');
    await cache.get('a');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  // REQ: after invalidate, get never gives a value read before the change.
  test('invalidate only affects the given key', async () => {
    const loader = vi.fn(async (k: string) => `v:${k}`);
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });
    await cache.get('a');
    await cache.get('b');
    cache.invalidate('a');
    await cache.get('b');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  // REQ: a get started after invalidate must not join a load that began before the change.
  test('get after invalidate does not join a load started before the change', async () => {
    const old = deferred<string>();
    const fresh = deferred<string>();
    const loader = vi.fn().mockReturnValueOnce(old.promise).mockReturnValueOnce(fresh.promise);
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

    const before = cache.get('a');
    cache.invalidate('a');
    const after = cache.get('a');

    expect(loader).toHaveBeenCalledTimes(2);
    fresh.resolve('new price');
    old.resolve('old price');
    await expect(after).resolves.toBe('new price');
    await expect(before).resolves.toBe('old price');
  });

  // REQ: a load that finishes after invalidate must not put its old value into the cache.
  test('an in-flight load finishing after invalidate is not cached', async () => {
    const old = deferred<string>();
    const loader = vi.fn().mockReturnValueOnce(old.promise).mockResolvedValueOnce('new price');
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

    const before = cache.get('a');
    cache.invalidate('a');
    old.resolve('old price');
    await expect(before).resolves.toBe('old price');

    await expect(cache.get('a')).resolves.toBe('new price');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  test('invalidate of an unknown key is a no-op', () => {
    const cache = createCache(async (k: string) => k, { ttlMs: 1000, now: () => 0 });
    expect(() => cache.invalidate('never-loaded')).not.toThrow();
  });
});

describe('option validation', () => {
  const loader = async (k: string) => k;

  // REQ: invalid options throw a RangeError.
  test.each([
    ['negative ttlMs', { ttlMs: -1 }],
    ['NaN ttlMs', { ttlMs: NaN }],
    ['string ttlMs', { ttlMs: '100' as unknown as number }],
    ['missing ttlMs', {} as { ttlMs: number }],
    ['non-function now', { ttlMs: 1, now: 5 as unknown as () => number }],
  ])('%s throws RangeError', (_name, options) => {
    expect(() => createCache(loader, options)).toThrow(RangeError);
  });

  test('undefined options throws RangeError', () => {
    expect(() => createCache(loader, undefined as unknown as { ttlMs: number })).toThrow(RangeError);
  });

  test('ttlMs of 0 is valid', () => {
    expect(() => createCache(loader, { ttlMs: 0, now: () => 0 })).not.toThrow();
  });
});
