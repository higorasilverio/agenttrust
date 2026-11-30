import { describe, it, expect } from 'vitest';
import { createCache } from '../src/index';

// Helpers: a controllable clock and a deferred-style loader.
function clock(start = 1000) {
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

// Let pending microtasks (including internal then-handlers) run.
const flush = () => new Promise<void>((r) => setTimeout(r, 0));

describe('createCache: basic get', () => {
  it('get resolves to the value returned by the loader', async () => {
    const cache = createCache(async (key: string) => `value:${key}`, { ttlMs: 100 });
    await expect(cache.get('a')).resolves.toBe('value:a');
  });

  it('get passes the key to the loader', async () => {
    const seen: string[] = [];
    const cache = createCache(
      async (key: string) => {
        seen.push(key);
        return key;
      },
      { ttlMs: 100 },
    );
    await cache.get('price-42');
    expect(seen).toEqual(['price-42']);
  });
});

describe('createCache: ttl', () => {
  it('reuses a loaded value before ttlMs has passed', async () => {
    const c = clock();
    let calls = 0;
    const cache = createCache(
      async () => ++calls,
      { ttlMs: 100, now: c.now },
    );
    await cache.get('a');
    c.advance(99);
    await expect(cache.get('a')).resolves.toBe(1);
    expect(calls).toBe(1);
  });

  it('reloads the value after ttlMs has passed', async () => {
    const c = clock();
    let calls = 0;
    const cache = createCache(
      async () => ++calls,
      { ttlMs: 100, now: c.now },
    );
    await cache.get('a');
    c.advance(101);
    await expect(cache.get('a')).resolves.toBe(2);
    expect(calls).toBe(2);
  });

  it('with ttlMs 0, a settled value is not reused', async () => {
    const c = clock();
    let calls = 0;
    const cache = createCache(
      async () => ++calls,
      { ttlMs: 0, now: c.now },
    );
    await cache.get('a');
    await cache.get('a');
    expect(calls).toBe(2);
  });

  it('measures the ttl from when the load succeeds, not from the get call', async () => {
    const c = clock();
    const d = deferred<number>();
    let calls = 0;
    const cache = createCache(
      () => {
        calls++;
        return d.promise;
      },
      { ttlMs: 100, now: c.now },
    );
    const p = cache.get('a');
    c.advance(500); // slow load: 500ms pass while in flight
    d.resolve(7);
    await expect(p).resolves.toBe(7);
    c.advance(50); // only 50ms since success, still fresh
    await cache.get('a');
    expect(calls).toBe(1);
  });
});

describe('createCache: concurrency', () => {
  it('concurrent gets for the same key call the loader only once', async () => {
    let calls = 0;
    const d = deferred<string>();
    const cache = createCache(
      () => {
        calls++;
        return d.promise;
      },
      { ttlMs: 100 },
    );
    const results = Promise.all([cache.get('a'), cache.get('a'), cache.get('a')]);
    d.resolve('x');
    await expect(results).resolves.toEqual(['x', 'x', 'x']);
    expect(calls).toBe(1);
  });

  it('gets for different keys each call the loader', async () => {
    let calls = 0;
    const cache = createCache(
      async (key: string) => {
        calls++;
        return key;
      },
      { ttlMs: 100 },
    );
    await Promise.all([cache.get('a'), cache.get('b')]);
    expect(calls).toBe(2);
  });
});

describe('createCache: failures', () => {
  it('a failing loader rejects the get with the loader error', async () => {
    const boom = new Error('pricing down');
    const cache = createCache(async () => {
      throw boom;
    }, { ttlMs: 100 });
    await expect(cache.get('a')).rejects.toBe(boom);
  });

  it('all concurrent callers receive the same loader error', async () => {
    const boom = new Error('pricing down');
    const d = deferred<string>();
    const cache = createCache(() => d.promise, { ttlMs: 100 });
    const p1 = cache.get('a');
    const p2 = cache.get('a');
    d.reject(boom);
    await expect(p1).rejects.toBe(boom);
    await expect(p2).rejects.toBe(boom);
  });

  it('a failure is not kept: the next get calls the loader again', async () => {
    let calls = 0;
    const cache = createCache(
      async () => {
        calls++;
        if (calls === 1) throw new Error('first try fails');
        return 'ok';
      },
      { ttlMs: 100 },
    );
    await expect(cache.get('a')).rejects.toThrow('first try fails');
    await expect(cache.get('a')).resolves.toBe('ok');
    expect(calls).toBe(2);
  });

  it('a loader that throws synchronously makes get reject instead of throwing', async () => {
    const boom = new Error('sync boom');
    const cache = createCache((): Promise<string> => {
      throw boom;
    }, { ttlMs: 100 });
    let result: Promise<string> | undefined;
    expect(() => {
      result = cache.get('a');
    }).not.toThrow();
    await expect(result).rejects.toBe(boom);
  });

  it('a failed load is not reused even if ttlMs has not passed', async () => {
    const c = clock();
    let calls = 0;
    const cache = createCache(
      async () => {
        calls++;
        throw new Error('nope');
      },
      { ttlMs: 1000, now: c.now },
    );
    await expect(cache.get('a')).rejects.toThrow();
    await expect(cache.get('a')).rejects.toThrow();
    expect(calls).toBe(2);
  });
});

describe('createCache: invalidate', () => {
  it('after invalidate, get reloads a settled value that is still within ttlMs', async () => {
    const c = clock();
    let price = 10;
    const cache = createCache(async () => price, { ttlMs: 1000, now: c.now });
    await expect(cache.get('a')).resolves.toBe(10);
    price = 12;
    cache.invalidate('a');
    await expect(cache.get('a')).resolves.toBe(12);
  });

  it('after invalidate, get does not join a load that started before the change', async () => {
    const d1 = deferred<number>();
    const d2 = deferred<number>();
    const queue = [d1, d2];
    let calls = 0;
    const cache = createCache(
      () => {
        calls++;
        return queue.shift()!.promise;
      },
      { ttlMs: 1000 },
    );
    const before = cache.get('a'); // in flight with the old price
    cache.invalidate('a');
    const after = cache.get('a');
    d2.resolve(12); // new price
    d1.resolve(10); // stale result arrives late
    await expect(after).resolves.toBe(12);
    await expect(before).resolves.toBe(10);
    expect(calls).toBe(2);
  });

  it('a stale in-flight load that finishes after invalidate does not poison the cache', async () => {
    const d1 = deferred<number>();
    const d2 = deferred<number>();
    const queue = [d1, d2];
    const cache = createCache(() => queue.shift()!.promise, { ttlMs: 1000 });
    const before = cache.get('a');
    cache.invalidate('a');
    const after = cache.get('a');
    d1.resolve(10); // old load finishes after the invalidate
    await before;
    await flush();
    d2.resolve(12);
    await expect(after).resolves.toBe(12);
    // The cache should now hold the new value, not the stale one.
    await expect(cache.get('a')).resolves.toBe(12);
  });

  it('invalidate of one key does not drop another key', async () => {
    let calls = 0;
    const cache = createCache(
      async (key: string) => {
        calls++;
        return key;
      },
      { ttlMs: 1000 },
    );
    await cache.get('a');
    await cache.get('b');
    cache.invalidate('a');
    await cache.get('b');
    expect(calls).toBe(2);
  });

  it('invalidate on a key that was never loaded does not throw', () => {
    const cache = createCache(async () => 1, { ttlMs: 100 });
    expect(() => cache.invalidate('missing')).not.toThrow();
  });
});

describe('createCache: options validation', () => {
  const loader = async () => 1;

  it('throws RangeError when options is missing', () => {
    expect(() => createCache(loader, undefined as any)).toThrow(RangeError);
  });

  it('throws RangeError when options is null', () => {
    expect(() => createCache(loader, null as any)).toThrow(RangeError);
  });

  it('throws RangeError when ttlMs is negative', () => {
    expect(() => createCache(loader, { ttlMs: -1 })).toThrow(RangeError);
  });

  it('throws RangeError when ttlMs is NaN', () => {
    expect(() => createCache(loader, { ttlMs: NaN })).toThrow(RangeError);
  });

  it('throws RangeError when ttlMs is not a number', () => {
    expect(() => createCache(loader, { ttlMs: '100' as any })).toThrow(RangeError);
  });

  it('throws RangeError when ttlMs is missing', () => {
    expect(() => createCache(loader, {} as any)).toThrow(RangeError);
  });

  it('throws RangeError when now is provided but is not a function', () => {
    expect(() => createCache(loader, { ttlMs: 100, now: 5 as any })).toThrow(RangeError);
  });

  it('accepts ttlMs of 0', () => {
    expect(() => createCache(loader, { ttlMs: 0 })).not.toThrow();
  });
});
