import { describe, expect, it, vi } from 'vitest';
import { TtlCache } from '../src/ttl-cache';

function setup<V = unknown>(ttlMs = 100) {
  const clock = { time: 0 };
  const cache = new TtlCache<V>({ ttlMs, now: () => clock.time });
  return { clock, cache };
}

function deferred<V>() {
  let resolve!: (value: V) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<V>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { resolve, reject, loader: vi.fn(() => promise) };
}

const loaderOf = <V>(value: V) => vi.fn(async () => value);

describe('TtlCache', () => {
  it.each([0, -1, NaN, Infinity])('rejects ttlMs %s', (ttlMs) => {
    expect(() => new TtlCache({ ttlMs, now: () => 0 })).toThrow(RangeError);
  });

  it.each(['', 5 as unknown as string])('rejects key %j without loading', async (key) => {
    const loader = loaderOf(1);
    await expect(setup().cache.get(key, loader)).rejects.toThrow(TypeError);
    expect(loader).not.toHaveBeenCalled();
  });

  it.each([undefined, null, 0, 'a'])('stores %s', async (value) => {
    const { cache } = setup();
    const loader = loaderOf<unknown>(value);
    expect(await cache.get('k', loader)).toBe(value);
    expect(await cache.get('k', loader)).toBe(value);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('counts age from load completion and expires at exactly ttlMs', async () => {
    const { clock, cache } = setup<number>();
    const first = deferred<number>();
    const result = cache.get('k', first.loader);
    clock.time = 50;
    first.resolve(1);
    await result;
    const next = loaderOf(2);
    clock.time = 149;
    expect(await cache.get('k', next)).toBe(1);
    clock.time = 150; // the read at 149 did not renew the value
    expect(await cache.get('k', next)).toBe(2);
  });

  it('shares a load per key and loads different keys independently', async () => {
    const { cache } = setup<number>();
    const a = deferred<number>();
    const other = loaderOf(9);
    const first = cache.get('a', a.loader);
    const second = cache.get('a', other);
    expect(await cache.get('b', loaderOf(2))).toBe(2);
    a.resolve(1);
    expect(await Promise.all([first, second])).toEqual([1, 1]);
    expect(other).not.toHaveBeenCalled();
  });

  it('gives all waiters the same error and does not store it', async () => {
    const { cache } = setup<number>();
    const failing = deferred<number>();
    const error = { code: 'down' };
    const results = Promise.allSettled([
      cache.get('k', failing.loader),
      cache.get('k', failing.loader),
    ]);
    failing.reject(error);
    for (const result of await results) {
      expect(result.status === 'rejected' && result.reason).toBe(error);
    }
    expect(await cache.get('k', loaderOf(2))).toBe(2);
  });

  it('does not return an expired value when the reload fails', async () => {
    const { clock, cache } = setup<number>();
    await cache.get('k', loaderOf(1));
    clock.time = 100;
    const error = new Error('down');
    await expect(cache.get('k', () => Promise.reject(error))).rejects.toBe(error);
    expect(await cache.get('k', loaderOf(2))).toBe(2);
  });

  it('invalidates a stored value and ignores unknown keys', async () => {
    const { cache } = setup<number>();
    await cache.get('k', loaderOf(1));
    expect(cache.invalidate('k')).toBeUndefined();
    expect(() => cache.invalidate('missing')).not.toThrow();
    expect(await cache.get('k', loaderOf(2))).toBe(2);
  });

  it.each(['resolves', 'rejects'])(
    'keeps a new load intact when an invalidated load %s',
    async (outcome) => {
      const { cache } = setup<number>();
      const old = deferred<number>();
      const fresh = deferred<number>();
      const oldResult = cache.get('k', old.loader);
      cache.invalidate('k');
      const freshResult = cache.get('k', fresh.loader);
      if (outcome === 'resolves') {
        old.resolve(1);
        expect(await oldResult).toBe(1);
      } else {
        old.reject(new Error('old'));
        await expect(oldResult).rejects.toThrow('old');
      }
      const joined = cache.get('k', loaderOf(3));
      fresh.resolve(2);
      expect(await Promise.all([freshResult, joined])).toEqual([2, 2]);
      expect(await cache.get('k', loaderOf(4))).toBe(2);
    },
  );

  it('does not store an invalidated load', async () => {
    const { cache } = setup<number>();
    const old = deferred<number>();
    const result = cache.get('k', old.loader);
    cache.invalidate('k');
    old.resolve(1);
    await result;
    expect(await cache.get('k', loaderOf(2))).toBe(2);
  });
});
