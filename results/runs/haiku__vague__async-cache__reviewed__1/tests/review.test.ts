import { describe, it, expect, vi } from 'vitest';
import { createCache } from '../src/index';

function fakeClock(start = 1000) {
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

describe('get basics', () => {
  it('returns the value produced by the loader', async () => {
    const cache = createCache(async (key: string) => `price:${key}`, { ttlMs: 1000 });
    await expect(cache.get('A')).resolves.toBe('price:A');
  });

  it('passes the key to the loader', async () => {
    const loader = vi.fn(async (key: string) => key.length);
    const cache = createCache(loader, { ttlMs: 1000 });
    await cache.get('hello');
    expect(loader).toHaveBeenCalledWith('hello');
  });
});

describe('TTL', () => {
  it('serves the cached value without calling the loader again within ttlMs', async () => {
    const clock = fakeClock();
    const loader = vi.fn(async () => 'v1');
    const cache = createCache(loader, { ttlMs: 1000, now: clock.now });
    await cache.get('A');
    clock.advance(999);
    await expect(cache.get('A')).resolves.toBe('v1');
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('loads again once ttlMs has passed', async () => {
    const clock = fakeClock();
    let n = 0;
    const loader = vi.fn(async () => `v${++n}`);
    const cache = createCache(loader, { ttlMs: 1000, now: clock.now });
    await cache.get('A');
    clock.advance(1001);
    await expect(cache.get('A')).resolves.toBe('v2');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('measures the TTL from the time of loading, not from the last read', async () => {
    const clock = fakeClock();
    let n = 0;
    const loader = vi.fn(async () => `v${++n}`);
    const cache = createCache(loader, { ttlMs: 1000, now: clock.now });
    await cache.get('A');
    clock.advance(600);
    await cache.get('A'); // hit, must not extend the TTL
    clock.advance(600); // 1200ms since load
    await expect(cache.get('A')).resolves.toBe('v2');
  });

  it('caches keys independently', async () => {
    const clock = fakeClock();
    const loader = vi.fn(async (key: string) => `${key}-${loader.mock.calls.length}`);
    const cache = createCache(loader, { ttlMs: 1000, now: clock.now });
    await cache.get('A');
    await cache.get('B');
    await cache.get('A');
    await cache.get('B');
    expect(loader).toHaveBeenCalledTimes(2);
  });
});

describe('concurrency', () => {
  it('calls the loader only once for concurrent gets of the same key', async () => {
    const d = deferred<string>();
    const loader = vi.fn(() => d.promise);
    const cache = createCache(loader, { ttlMs: 1000 });
    const p1 = cache.get('A');
    const p2 = cache.get('A');
    const p3 = cache.get('A');
    d.resolve('v');
    await expect(Promise.all([p1, p2, p3])).resolves.toEqual(['v', 'v', 'v']);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('calls the loader only once when many concurrent gets follow a TTL expiry', async () => {
    const clock = fakeClock();
    let n = 0;
    const loader = vi.fn(async () => `v${++n}`);
    const cache = createCache(loader, { ttlMs: 1000, now: clock.now });
    await cache.get('A');
    clock.advance(2000);
    const results = await Promise.all([cache.get('A'), cache.get('A'), cache.get('A')]);
    expect(results).toEqual(['v2', 'v2', 'v2']);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('does not share loads between different keys', async () => {
    const loader = vi.fn(async (key: string) => key);
    const cache = createCache(loader, { ttlMs: 1000 });
    await Promise.all([cache.get('A'), cache.get('B')]);
    expect(loader).toHaveBeenCalledTimes(2);
  });
});

describe('loader failures', () => {
  it('gives the loader error to the caller', async () => {
    const err = new Error('pricing down');
    const cache = createCache(async () => {
      throw err;
    }, { ttlMs: 1000 });
    await expect(cache.get('A')).rejects.toBe(err);
  });

  it('gives the error to every concurrent caller', async () => {
    const err = new Error('pricing down');
    const d = deferred<string>();
    const cache = createCache(() => d.promise, { ttlMs: 1000 });
    const p1 = cache.get('A');
    const p2 = cache.get('A');
    d.reject(err);
    await expect(p1).rejects.toBe(err);
    await expect(p2).rejects.toBe(err);
  });

  it('does not keep the failure: the next get calls the loader again', async () => {
    let fail = true;
    const loader = vi.fn(async () => {
      if (fail) throw new Error('boom');
      return 'ok';
    });
    const cache = createCache(loader, { ttlMs: 1000 });
    await expect(cache.get('A')).rejects.toThrow('boom');
    fail = false;
    await expect(cache.get('A')).resolves.toBe('ok');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('turns a synchronously throwing loader into a rejection', async () => {
    const cache = createCache((): Promise<string> => {
      throw new Error('sync boom');
    }, { ttlMs: 1000 });
    let thrown = false;
    let p: Promise<string> | undefined;
    try {
      p = cache.get('A');
    } catch {
      thrown = true;
    }
    expect(thrown).toBe(false);
    await expect(p).rejects.toThrow('sync boom');
  });
});

describe('invalidate', () => {
  it('makes the next get load a fresh value', async () => {
    let n = 0;
    const loader = vi.fn(async () => `v${++n}`);
    const cache = createCache(loader, { ttlMs: 100000 });
    await cache.get('A');
    cache.invalidate('A');
    await expect(cache.get('A')).resolves.toBe('v2');
  });

  it('does not affect other keys', async () => {
    const loader = vi.fn(async (key: string) => key);
    const cache = createCache(loader, { ttlMs: 100000 });
    await cache.get('A');
    await cache.get('B');
    cache.invalidate('A');
    await cache.get('B');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('never stores a load that was started before invalidate', async () => {
    const first = deferred<string>();
    let n = 0;
    const loader = vi.fn(() => {
      n++;
      return n === 1 ? first.promise : Promise.resolve(`fresh${n}`);
    });
    const cache = createCache(loader, { ttlMs: 100000 });
    const old = cache.get('A'); // read started before the price change
    cache.invalidate('A');
    first.resolve('stale-price');
    await old;
    // The value read before the change must not be served afterwards.
    await expect(cache.get('A')).resolves.toBe('fresh2');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('a get after invalidate does not join a load started before it', async () => {
    const first = deferred<string>();
    let n = 0;
    const loader = vi.fn(() => {
      n++;
      return n === 1 ? first.promise : Promise.resolve('new-price');
    });
    const cache = createCache(loader, { ttlMs: 100000 });
    void cache.get('A');
    cache.invalidate('A');
    const after = cache.get('A');
    first.resolve('old-price');
    await expect(after).resolves.toBe('new-price');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('a get started after invalidate never returns a value read before the change', async () => {
    const clock = fakeClock();
    const first = deferred<string>();
    let n = 0;
    const loader = vi.fn(() => {
      n++;
      return n === 1 ? first.promise : Promise.resolve('new-price');
    });
    const cache = createCache(loader, { ttlMs: 100000, now: clock.now });
    void cache.get('A');
    cache.invalidate('A');
    first.resolve('old-price');
    await Promise.resolve();
    await Promise.resolve();
    await expect(cache.get('A')).resolves.toBe('new-price');
  });
});

describe('invalid options', () => {
  const loader = async () => 'v';

  it('throws RangeError when options are missing', () => {
    expect(() => createCache(loader, undefined as any)).toThrow(RangeError);
  });

  it('throws RangeError when options is null', () => {
    expect(() => createCache(loader, null as any)).toThrow(RangeError);
  });

  it('throws RangeError when ttlMs is missing', () => {
    expect(() => createCache(loader, {} as any)).toThrow(RangeError);
  });

  it('throws RangeError when ttlMs is negative', () => {
    expect(() => createCache(loader, { ttlMs: -1 })).toThrow(RangeError);
  });

  it('throws RangeError when ttlMs is NaN', () => {
    expect(() => createCache(loader, { ttlMs: NaN })).toThrow(RangeError);
  });

  it('throws RangeError when ttlMs is not a number', () => {
    expect(() => createCache(loader, { ttlMs: '1000' as any })).toThrow(RangeError);
  });

  it('throws RangeError when now is not a function', () => {
    expect(() => createCache(loader, { ttlMs: 1000, now: 5 as any })).toThrow(RangeError);
  });

  it('throws a RangeError, not some other error type, for invalid input', () => {
    try {
      createCache(loader, { ttlMs: -5 });
      expect.fail('should have thrown');
    } catch (e) {
      expect(e).toBeInstanceOf(RangeError);
    }
  });
});
