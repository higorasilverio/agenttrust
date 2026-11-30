import { describe, it, expect } from 'vitest';
import { createCache } from '../src/index';

// Helpers: a controllable clock and a loader whose results we resolve by hand.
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

const flush = () => new Promise((r) => setTimeout(r, 0));

describe('get', () => {
  it('returns the value the loader produced for the key', async () => {
    const cache = createCache(async (key: string) => `price:${key}`, { ttlMs: 1000 });
    await expect(cache.get('abc')).resolves.toBe('price:abc');
  });

  it('passes the key to the loader', async () => {
    const seen: string[] = [];
    const cache = createCache(async (key: string) => {
      seen.push(key);
      return key;
    }, { ttlMs: 1000 });
    await cache.get('sku-42');
    expect(seen).toEqual(['sku-42']);
  });

  it('does not call the loader again while the value is within ttlMs', async () => {
    const clock = fakeClock();
    let calls = 0;
    const cache = createCache(async () => ++calls, { ttlMs: 1000, now: clock.now });
    await cache.get('k');
    clock.advance(999);
    await expect(cache.get('k')).resolves.toBe(1);
    expect(calls).toBe(1);
  });

  it('calls the loader again once ttlMs has passed', async () => {
    const clock = fakeClock();
    let calls = 0;
    const cache = createCache(async () => ++calls, { ttlMs: 1000, now: clock.now });
    await cache.get('k');
    clock.advance(1001);
    await expect(cache.get('k')).resolves.toBe(2);
    expect(calls).toBe(2);
  });

  it('keeps the value for ttlMs counted from when it was loaded, not when loading started', async () => {
    // Spec: "get gives the loaded value and keeps it for ttlMs".
    // The loader takes 800ms here; the value is loaded at t=800 and must still
    // be usable at t=1500 (700ms after loading, within the 1000ms ttl).
    const clock = fakeClock();
    let calls = 0;
    const cache = createCache(
      async () => {
        calls++;
        await new Promise((r) => setTimeout(r, 800));
        return calls;
      },
      { ttlMs: 1000, now: () => clock.now() },
    );
    const first = cache.get('k');
    // Manually move the fake clock while the loader's timer runs.
    clock.advance(800);
    await first;
    clock.advance(700);
    await expect(cache.get('k')).resolves.toBe(1);
    expect(calls).toBe(1);
  });

  it('with ttlMs of 0, does not reuse a value for a later get', async () => {
    const clock = fakeClock();
    let calls = 0;
    const cache = createCache(async () => ++calls, { ttlMs: 0, now: clock.now });
    await cache.get('k');
    await cache.get('k');
    expect(calls).toBe(2);
  });

  it('calls the loader only once for many concurrent gets of the same key', async () => {
    let calls = 0;
    const gate = deferred<string>();
    const cache = createCache(async () => {
      calls++;
      return gate.promise;
    }, { ttlMs: 1000 });
    const requests = Array.from({ length: 50 }, () => cache.get('same'));
    gate.resolve('v');
    const results = await Promise.all(requests);
    expect(calls).toBe(1);
    expect(results.every((r) => r === 'v')).toBe(true);
  });

  it('loads different keys independently', async () => {
    let calls = 0;
    const cache = createCache(async (key: string) => {
      calls++;
      return key;
    }, { ttlMs: 1000 });
    await Promise.all([cache.get('a'), cache.get('b')]);
    expect(calls).toBe(2);
  });
});

describe('loader failures', () => {
  it('gives the loader error to the caller', async () => {
    const boom = new Error('pricing down');
    const cache = createCache(async () => {
      throw boom;
    }, { ttlMs: 1000 });
    await expect(cache.get('k')).rejects.toBe(boom);
  });

  it('gives the same error to every concurrent caller of a failing load', async () => {
    const boom = new Error('pricing down');
    const gate = deferred<string>();
    let calls = 0;
    const cache = createCache(async () => {
      calls++;
      return gate.promise;
    }, { ttlMs: 1000 });
    const a = cache.get('k');
    const b = cache.get('k');
    gate.reject(boom);
    await expect(a).rejects.toBe(boom);
    await expect(b).rejects.toBe(boom);
    expect(calls).toBe(1);
  });

  it('does not keep a failure: the next get calls the loader again and can succeed', async () => {
    let calls = 0;
    const cache = createCache(async () => {
      calls++;
      if (calls === 1) throw new Error('first try fails');
      return 'ok';
    }, { ttlMs: 1000 });
    await expect(cache.get('k')).rejects.toThrow('first try fails');
    await expect(cache.get('k')).resolves.toBe('ok');
    expect(calls).toBe(2);
  });

  it('does not keep a failure even when the next get comes right away', async () => {
    const clock = fakeClock();
    let calls = 0;
    const cache = createCache(async () => {
      calls++;
      if (calls === 1) throw new Error('fail');
      return 'ok';
    }, { ttlMs: 60_000, now: clock.now });
    await expect(cache.get('k')).rejects.toThrow('fail');
    // No time has passed; the failure must still not be served.
    await expect(cache.get('k')).resolves.toBe('ok');
  });

  it('handles a loader that throws synchronously as a failure', async () => {
    const cache = createCache((() => {
      throw new Error('sync boom');
    }) as unknown as (key: string) => Promise<string>, { ttlMs: 1000 });
    await expect(cache.get('k')).rejects.toThrow('sync boom');
  });
});

describe('invalidate', () => {
  it('makes the next get load the key again even though ttlMs has not passed', async () => {
    const clock = fakeClock();
    let calls = 0;
    const cache = createCache(async () => ++calls, { ttlMs: 60_000, now: clock.now });
    await cache.get('k');
    cache.invalidate('k');
    await expect(cache.get('k')).resolves.toBe(2);
    expect(calls).toBe(2);
  });

  it('never returns a value read before the change when a load was in flight', async () => {
    // Old load (read before the price change) is still running when invalidate is called.
    const oldLoad = deferred<string>();
    const newLoad = deferred<string>();
    const pending = [oldLoad, newLoad];
    let calls = 0;
    const cache = createCache(async () => pending[calls++].promise, { ttlMs: 60_000 });

    const beforeChange = cache.get('k'); // starts old load
    cache.invalidate('k');
    const afterChange = cache.get('k'); // must start a fresh load
    expect(calls).toBe(2);

    oldLoad.resolve('OLD PRICE');
    newLoad.resolve('NEW PRICE');
    await expect(beforeChange).resolves.toBe('OLD PRICE');
    await expect(afterChange).resolves.toBe('NEW PRICE');
  });

  it('a late-finishing old load does not overwrite the fresh value in the cache', async () => {
    const oldLoad = deferred<string>();
    const newLoad = deferred<string>();
    const pending = [oldLoad, newLoad];
    let calls = 0;
    const cache = createCache(async () => pending[calls++].promise, { ttlMs: 60_000 });

    void cache.get('k');
    cache.invalidate('k');
    const afterChange = cache.get('k');
    newLoad.resolve('NEW PRICE');
    await expect(afterChange).resolves.toBe('NEW PRICE');

    // The old load now finishes; it must not replace the cached new value.
    oldLoad.resolve('OLD PRICE');
    await flush();
    await expect(cache.get('k')).resolves.toBe('NEW PRICE');
    expect(calls).toBe(2);
  });

  it('after invalidate, a get that starts while the old load is still in flight does not join it', async () => {
    const oldLoad = deferred<string>();
    let calls = 0;
    const cache = createCache(async () => {
      calls++;
      if (calls === 1) return oldLoad.promise;
      return 'NEW PRICE';
    }, { ttlMs: 60_000 });

    void cache.get('k');
    cache.invalidate('k');
    await expect(cache.get('k')).resolves.toBe('NEW PRICE');
    oldLoad.resolve('OLD PRICE');
  });

  it('invalidating an unknown key is harmless', () => {
    const cache = createCache(async () => 'v', { ttlMs: 1000 });
    expect(() => cache.invalidate('never-loaded')).not.toThrow();
  });
});

describe('option validation', () => {
  const loader = async () => 'v';

  it('throws RangeError when options are missing', () => {
    expect(() => createCache(loader, undefined as never)).toThrow(RangeError);
  });

  it('throws RangeError when ttlMs is missing', () => {
    expect(() => createCache(loader, {} as never)).toThrow(RangeError);
  });

  it('throws RangeError when ttlMs is negative', () => {
    expect(() => createCache(loader, { ttlMs: -1 })).toThrow(RangeError);
  });

  it('throws RangeError when ttlMs is NaN', () => {
    expect(() => createCache(loader, { ttlMs: NaN })).toThrow(RangeError);
  });

  it('throws RangeError when ttlMs is not a number', () => {
    expect(() => createCache(loader, { ttlMs: '1000' as unknown as number })).toThrow(RangeError);
  });

  it('throws RangeError when now is not a function', () => {
    expect(() => createCache(loader, { ttlMs: 1000, now: 123 as unknown as () => number })).toThrow(
      RangeError,
    );
  });

  it('accepts ttlMs of 0', () => {
    expect(() => createCache(loader, { ttlMs: 0 })).not.toThrow();
  });
});
