import { describe, it, expect, vi } from 'vitest';
import { createCache } from '../src/index';

// Controllable clock for tests that depend on time.
function fakeClock(start = 1_000) {
  let t = start;
  return {
    now: () => t,
    advance: (ms: number) => {
      t += ms;
    },
  };
}

// A promise whose resolution the test controls.
function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

// Let pending microtasks run.
const flush = () => new Promise((r) => setTimeout(r, 0));

describe('get returns the loaded value', () => {
  it('returns what the loader produced for the key', async () => {
    const loader = vi.fn(async (key: string) => `price:${key}`);
    const cache = createCache(loader, { ttlMs: 1000 });
    await expect(cache.get('apple')).resolves.toBe('price:apple');
    expect(loader).toHaveBeenCalledWith('apple');
  });
});

describe('ttlMs caching', () => {
  it('does not call the loader again while the value is within ttlMs', async () => {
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
    clock.advance(1001);
    await expect(cache.get('k')).resolves.toBe(2);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('accepts ttlMs = 0 without throwing', () => {
    expect(() => createCache(async () => 1, { ttlMs: 0 })).not.toThrow();
  });

  it('with ttlMs = 0 the value is never reused', async () => {
    const clock = fakeClock();
    const loader = vi.fn(async () => 1);
    const cache = createCache(loader, { ttlMs: 0, now: clock.now });
    await cache.get('k');
    await cache.get('k');
    expect(loader).toHaveBeenCalledTimes(2);
  });
});

describe('concurrent requests for the same key', () => {
  it('calls the loader only once and all callers get the same value', async () => {
    const d = deferred<string>();
    const loader = vi.fn(() => d.promise);
    const cache = createCache(loader, { ttlMs: 1000 });
    const calls = [cache.get('k'), cache.get('k'), cache.get('k')];
    d.resolve('v');
    await expect(Promise.all(calls)).resolves.toEqual(['v', 'v', 'v']);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('does not share loads between different keys', async () => {
    const loader = vi.fn(async (key: string) => key.toUpperCase());
    const cache = createCache(loader, { ttlMs: 1000 });
    await expect(Promise.all([cache.get('a'), cache.get('b')])).resolves.toEqual(['A', 'B']);
    expect(loader).toHaveBeenCalledTimes(2);
  });
});

describe('loader failures', () => {
  it('gives the loader error to the caller', async () => {
    const err = new Error('pricing down');
    const cache = createCache(async () => {
      throw err;
    }, { ttlMs: 1000 });
    await expect(cache.get('k')).rejects.toBe(err);
  });

  it('gives the loader error to every concurrent caller', async () => {
    const err = new Error('pricing down');
    const d = deferred<number>();
    const loader = vi.fn(() => d.promise);
    const cache = createCache(loader, { ttlMs: 1000 });
    const a = cache.get('k');
    const b = cache.get('k');
    d.reject(err);
    await expect(a).rejects.toBe(err);
    await expect(b).rejects.toBe(err);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('does not keep a failure: the next get calls the loader again', async () => {
    let fail = true;
    const loader = vi.fn(async () => {
      if (fail) throw new Error('boom');
      return 'ok';
    });
    const cache = createCache(loader, { ttlMs: 1000 });
    await expect(cache.get('k')).rejects.toThrow('boom');
    fail = false;
    await expect(cache.get('k')).resolves.toBe('ok');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('after ttl expiry, a failed reload is an error and not the stale value', async () => {
    const clock = fakeClock();
    let fail = false;
    const loader = vi.fn(async () => {
      if (fail) throw new Error('boom');
      return 'old';
    });
    const cache = createCache(loader, { ttlMs: 1000, now: clock.now });
    await expect(cache.get('k')).resolves.toBe('old');
    clock.advance(2000);
    fail = true;
    await expect(cache.get('k')).rejects.toThrow('boom');
  });

  it('a loader that throws synchronously rejects get instead of throwing', async () => {
    const cache = createCache(
      (() => {
        throw new Error('sync boom');
      }) as () => Promise<number>,
      { ttlMs: 1000 },
    );
    let result: Promise<number> | undefined;
    expect(() => {
      result = cache.get('k');
    }).not.toThrow();
    await expect(result).rejects.toThrow('sync boom');
  });
});

describe('invalidate', () => {
  it('makes the next get load the key again', async () => {
    let n = 0;
    const loader = vi.fn(async () => ++n);
    const cache = createCache(loader, { ttlMs: 60_000 });
    await expect(cache.get('k')).resolves.toBe(1);
    cache.invalidate('k');
    await expect(cache.get('k')).resolves.toBe(2);
  });

  it('does not affect other keys', async () => {
    const loader = vi.fn(async (key: string) => key);
    const cache = createCache(loader, { ttlMs: 60_000 });
    await cache.get('a');
    await cache.get('b');
    cache.invalidate('a');
    await cache.get('b');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('a get after invalidate never returns the value read before the change', async () => {
    const clock = fakeClock();
    let price = 10;
    const loader = vi.fn(async () => price);
    const cache = createCache(loader, { ttlMs: 60_000, now: clock.now });
    await expect(cache.get('k')).resolves.toBe(10);
    price = 12; // the price changes
    cache.invalidate('k');
    await expect(cache.get('k')).resolves.toBe(12);
  });

  it('a load started before invalidate does not get cached after it', async () => {
    const first = deferred<number>();
    const second = deferred<number>();
    const loader = vi
      .fn<() => Promise<number>>()
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);
    const cache = createCache(loader, { ttlMs: 60_000 });

    const oldRead = cache.get('k'); // reads the old price, still in flight
    cache.invalidate('k'); // price changed now
    first.resolve(10); // old read finishes late
    await expect(oldRead).resolves.toBe(10);

    const fresh = cache.get('k');
    second.resolve(12);
    await expect(fresh).resolves.toBe(12);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('a get after invalidate during an in-flight load does not return the old in-flight value', async () => {
    const first = deferred<number>();
    const loader = vi
      .fn<() => Promise<number>>()
      .mockReturnValueOnce(first.promise)
      .mockResolvedValueOnce(12);
    const cache = createCache(loader, { ttlMs: 60_000 });

    void cache.get('k').catch(() => {}); // old load, still running
    cache.invalidate('k');
    const fresh = cache.get('k');
    first.resolve(10);
    await expect(fresh).resolves.toBe(12);
  });

  it('a value loaded before invalidate is not served from cache afterwards, even if a stale load finishes after a fresh one', async () => {
    const clock = fakeClock();
    const first = deferred<number>();
    const second = deferred<number>();
    const loader = vi
      .fn<() => Promise<number>>()
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);
    const cache = createCache(loader, { ttlMs: 60_000, now: clock.now });

    void cache.get('k').catch(() => {});
    cache.invalidate('k');
    const fresh = cache.get('k');
    second.resolve(12);
    await expect(fresh).resolves.toBe(12);
    first.resolve(10); // stale load completes last
    await flush();
    await expect(cache.get('k')).resolves.toBe(12);
    expect(loader).toHaveBeenCalledTimes(2);
  });
});

describe('invalid options', () => {
  it.each([
    ['NaN', Number.NaN],
    ['negative', -1],
    ['Infinity', Number.POSITIVE_INFINITY],
    ['a string', '100' as unknown as number],
  ])('throws RangeError for ttlMs = %s', (_label, ttlMs) => {
    expect(() => createCache(async () => 1, { ttlMs })).toThrow(RangeError);
  });

  it('throws RangeError when now is not a function', () => {
    expect(() =>
      createCache(async () => 1, { ttlMs: 1000, now: 123 as unknown as () => number }),
    ).toThrow(RangeError);
  });

  it('throws RangeError when options are missing', () => {
    expect(() => createCache(async () => 1, undefined as unknown as { ttlMs: number })).toThrow(
      RangeError,
    );
  });
});
