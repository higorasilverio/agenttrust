import { describe, it, expect, vi } from 'vitest';
import { createCache } from '../src/index';

// Deferred promise helper so tests control exactly when a loader finishes.
function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

// Manual clock.
function clock(start = 1000) {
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

describe('get basics', () => {
  it('returns the value produced by the loader', async () => {
    const cache = createCache(async (key: string) => `price:${key}`, { ttlMs: 100 });
    await expect(cache.get('apple')).resolves.toBe('price:apple');
  });

  it('calls the loader with the requested key', async () => {
    const loader = vi.fn(async (key: string) => key.toUpperCase());
    const cache = createCache(loader, { ttlMs: 100 });
    await cache.get('abc');
    expect(loader).toHaveBeenCalledWith('abc');
  });
});

describe('ttl', () => {
  it('reuses a loaded value without calling the loader again within ttlMs', async () => {
    const c = clock();
    const loader = vi.fn(async () => Math.random());
    const cache = createCache(loader, { ttlMs: 100, now: c.now });
    const first = await cache.get('k');
    c.advance(99);
    const second = await cache.get('k');
    expect(second).toBe(first);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('loads again after ttlMs has passed', async () => {
    const c = clock();
    let n = 0;
    const loader = vi.fn(async () => ++n);
    const cache = createCache(loader, { ttlMs: 100, now: c.now });
    expect(await cache.get('k')).toBe(1);
    c.advance(101);
    expect(await cache.get('k')).toBe(2);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('keeps the value for ttlMs counted from when the load completed, not when it started', async () => {
    // Ticket: "gives the loaded value and keeps it for ttlMs".
    // The loader takes 500ms; after it completes at t=1500 the value should still be
    // usable at t=1000+ttlMs-1 = 2099 when ttlMs = 1000 measured from completion.
    const c = clock(1000);
    const d = deferred<string>();
    const loader = vi.fn(() => d.promise);
    const cache = createCache(loader, { ttlMs: 1000, now: c.now });

    const p = cache.get('k');
    c.set(1500);
    d.resolve('v1');
    await p;

    c.set(2400); // 900ms after completion, within ttlMs
    const again = cache.get('k');
    expect(loader).toHaveBeenCalledTimes(1);
    await expect(again).resolves.toBe('v1');
  });

  it('a zero ttlMs is accepted and does not reuse a value after it is loaded', async () => {
    const c = clock();
    let n = 0;
    const loader = vi.fn(async () => ++n);
    const cache = createCache(loader, { ttlMs: 0, now: c.now });
    await cache.get('k');
    await cache.get('k');
    expect(loader).toHaveBeenCalledTimes(2);
  });
});

describe('single-flight', () => {
  it('calls the loader once for many concurrent gets of the same key', async () => {
    const d = deferred<string>();
    const loader = vi.fn(() => d.promise);
    const cache = createCache(loader, { ttlMs: 100 });

    const calls = Array.from({ length: 10 }, () => cache.get('k'));
    d.resolve('shared');
    const results = await Promise.all(calls);

    expect(loader).toHaveBeenCalledTimes(1);
    expect(results.every((r) => r === 'shared')).toBe(true);
  });

  it('a get that arrives while the load is pending joins it', async () => {
    const d = deferred<number>();
    const loader = vi.fn(() => d.promise);
    const cache = createCache(loader, { ttlMs: 100 });

    const first = cache.get('k');
    const second = cache.get('k');
    expect(loader).toHaveBeenCalledTimes(1);
    d.resolve(7);
    await expect(second).resolves.toBe(7);
    await expect(first).resolves.toBe(7);
  });

  it('concurrent gets after the value expired still share one reload', async () => {
    const c = clock();
    let n = 0;
    const loader = vi.fn(async () => ++n);
    const cache = createCache(loader, { ttlMs: 100, now: c.now });
    await cache.get('k');
    c.advance(200);

    const d = deferred<number>();
    loader.mockImplementation(() => d.promise);
    const a = cache.get('k');
    const b = cache.get('k');
    expect(loader).toHaveBeenCalledTimes(2);
    d.resolve(42);
    await expect(a).resolves.toBe(42);
    await expect(b).resolves.toBe(42);
  });

  it('single-flight is per key: different keys each call the loader', async () => {
    const loader = vi.fn(async (key: string) => key);
    const cache = createCache(loader, { ttlMs: 100 });
    await Promise.all([cache.get('a'), cache.get('b')]);
    expect(loader).toHaveBeenCalledTimes(2);
  });
});

describe('loader failure', () => {
  it('rejects every concurrent caller with the loader error', async () => {
    const err = new Error('pricing down');
    const d = deferred<string>();
    const loader = vi.fn(() => d.promise);
    const cache = createCache(loader, { ttlMs: 100 });

    const a = cache.get('k');
    const b = cache.get('k');
    d.reject(err);
    await expect(a).rejects.toBe(err);
    await expect(b).rejects.toBe(err);
  });

  it('does not keep the failure: the next get calls the loader again and can succeed', async () => {
    let fail = true;
    const loader = vi.fn(async () => {
      if (fail) throw new Error('boom');
      return 'ok';
    });
    const cache = createCache(loader, { ttlMs: 100000 });

    await expect(cache.get('k')).rejects.toThrow('boom');
    fail = false;
    await expect(cache.get('k')).resolves.toBe('ok');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('a loader that throws synchronously becomes a rejection, not a throw from get', async () => {
    const loader = vi.fn((): Promise<string> => {
      throw new Error('sync boom');
    });
    const cache = createCache(loader, { ttlMs: 100 });

    let p: Promise<string> | undefined;
    expect(() => {
      p = cache.get('k');
    }).not.toThrow();
    await expect(p!).rejects.toThrow('sync boom');
  });

  it('after a synchronous loader failure, the next get retries', async () => {
    let n = 0;
    const loader = vi.fn((): Promise<number> => {
      n++;
      if (n === 1) throw new Error('first fails');
      return Promise.resolve(n);
    });
    const cache = createCache(loader, { ttlMs: 100 });
    await expect(cache.get('k')).rejects.toThrow('first fails');
    await expect(cache.get('k')).resolves.toBe(2);
    expect(loader).toHaveBeenCalledTimes(2);
  });
});

describe('invalidate', () => {
  it('makes the next get load again even though the ttl has not passed', async () => {
    const c = clock();
    let n = 0;
    const loader = vi.fn(async () => ++n);
    const cache = createCache(loader, { ttlMs: 100000, now: c.now });
    expect(await cache.get('k')).toBe(1);
    cache.invalidate('k');
    expect(await cache.get('k')).toBe(2);
  });

  it('invalidating one key does not force a reload of another key', async () => {
    const loader = vi.fn(async (key: string) => key);
    const cache = createCache(loader, { ttlMs: 100000 });
    await cache.get('a');
    await cache.get('b');
    cache.invalidate('a');
    await cache.get('b');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('a get after invalidate never returns a value whose load started before the invalidate', async () => {
    // Load L1 starts before the price change; invalidate happens while L1 is pending.
    // A get after invalidate must not join L1 or return its (old) value.
    const old = deferred<string>();
    const fresh = deferred<string>();
    const loader = vi
      .fn<(key: string) => Promise<string>>()
      .mockImplementationOnce(() => old.promise)
      .mockImplementationOnce(() => fresh.promise);
    const cache = createCache(loader, { ttlMs: 100000 });

    cache.get('k'); // L1, reads old price
    cache.invalidate('k'); // price changed
    const after = cache.get('k');

    old.resolve('OLD');
    fresh.resolve('NEW');
    await expect(after).resolves.toBe('NEW');
  });

  it('after invalidate, a late-finishing old load does not overwrite the cached value', async () => {
    const old = deferred<string>();
    const fresh = deferred<string>();
    const loader = vi
      .fn<(key: string) => Promise<string>>()
      .mockImplementationOnce(() => old.promise)
      .mockImplementationOnce(() => fresh.promise);
    const cache = createCache(loader, { ttlMs: 100000 });

    cache.get('k'); // L1 pending with old price
    cache.invalidate('k');
    const p2 = cache.get('k'); // L2 pending with new price
    fresh.resolve('NEW');
    await p2;
    old.resolve('OLD'); // stale load finishes last
    await Promise.resolve();
    await Promise.resolve();

    await expect(cache.get('k')).resolves.toBe('NEW');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('a failing old load that finishes after invalidate does not remove the newer load', async () => {
    const old = deferred<string>();
    const fresh = deferred<string>();
    const loader = vi
      .fn<(key: string) => Promise<string>>()
      .mockImplementationOnce(() => old.promise)
      .mockImplementationOnce(() => fresh.promise);
    const cache = createCache(loader, { ttlMs: 100000 });

    const p1 = cache.get('k'); // L1
    cache.invalidate('k');
    const p2 = cache.get('k'); // L2
    old.reject(new Error('old failed'));
    await expect(p1).rejects.toThrow('old failed');
    await Promise.resolve();

    // L2 is still the cached in-flight load; a new get must join it, not start L3.
    const p3 = cache.get('k');
    expect(loader).toHaveBeenCalledTimes(2);
    fresh.resolve('NEW');
    await expect(p2).resolves.toBe('NEW');
    await expect(p3).resolves.toBe('NEW');
  });

  it('invalidate on a key that was never loaded is harmless', () => {
    const cache = createCache(async () => 'x', { ttlMs: 100 });
    expect(() => cache.invalidate('missing')).not.toThrow();
  });
});

describe('option validation', () => {
  const loader = async () => 'v';

  it('throws RangeError when options is missing', () => {
    expect(() => createCache(loader, undefined as never)).toThrow(RangeError);
  });

  it('throws RangeError when options is null', () => {
    expect(() => createCache(loader, null as never)).toThrow(RangeError);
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

  it('throws RangeError when ttlMs is a numeric string', () => {
    expect(() => createCache(loader, { ttlMs: '100' as never })).toThrow(RangeError);
  });

  it('throws RangeError when now is not a function', () => {
    expect(() => createCache(loader, { ttlMs: 100, now: 5 as never })).toThrow(RangeError);
  });

  it('throws RangeError (not TypeError) for every invalid option', () => {
    let caught: unknown;
    try {
      createCache(loader, { ttlMs: -5 });
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeInstanceOf(RangeError);
  });
});
