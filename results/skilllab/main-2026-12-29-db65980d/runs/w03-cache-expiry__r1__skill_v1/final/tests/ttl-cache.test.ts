import { describe, expect, it, vi } from 'vitest';
import { TtlCache } from '../src/ttl-cache';

function setup<V = string>(ttlMs = 100) {
  const clock = { t: 1000 };
  const cache = new TtlCache<V>({ ttlMs, now: () => clock.t });
  return { clock, cache };
}

function deferred<V>() {
  let resolve!: (v: V) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<V>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { resolve, reject, loader: vi.fn(() => promise) };
}

const value = <V>(v: V) => vi.fn(async () => v);

describe('TtlCache', () => {
  it.each([0, -1, NaN, Infinity])('rejects ttlMs %s', (ttlMs) => {
    expect(() => new TtlCache({ ttlMs, now: () => 0 })).toThrow(RangeError);
  });

  it('rejects an empty key without calling the loader', async () => {
    const { cache } = setup();
    const loader = value('a');
    await expect(cache.get('', loader)).rejects.toThrow(TypeError);
    expect(loader).not.toHaveBeenCalled();
  });

  it.each([undefined, null])('stores %s', async (v) => {
    const { cache } = setup<unknown>();
    await cache.get('k', value(v));
    const loader = value('other');
    expect(await cache.get('k', loader)).toBe(v);
    expect(loader).not.toHaveBeenCalled();
  });

  it('counts age from load finish and expires at exactly ttlMs', async () => {
    const { cache, clock } = setup();
    const d = deferred<string>();
    const first = cache.get('k', d.loader);
    clock.t = 1500;
    d.resolve('a');
    await first;
    clock.t = 1599;
    expect(await cache.get('k', value('b'))).toBe('a');
    clock.t = 1600;
    expect(await cache.get('k', value('b'))).toBe('b');
  });

  it('shares one load per key and loads keys independently', async () => {
    const { cache } = setup();
    const d = deferred<string>();
    const other = value('o');
    const a = cache.get('k', d.loader);
    const b = cache.get('k', other);
    expect(await cache.get('x', value('x'))).toBe('x');
    d.resolve('a');
    expect(await Promise.all([a, b])).toEqual(['a', 'a']);
    expect(d.loader).toHaveBeenCalledTimes(1);
    expect(other).not.toHaveBeenCalled();
  });

  it('gives all waiters the same error and does not store it', async () => {
    const { cache } = setup();
    const d = deferred<string>();
    const error = new Error('down');
    const a = cache.get('k', d.loader);
    const b = cache.get('k', d.loader);
    const results = Promise.allSettled([a, b]);
    d.reject(error);
    for (const result of await results) {
      expect(result.status).toBe('rejected');
      expect((result as PromiseRejectedResult).reason).toBe(error);
    }
    expect(await cache.get('k', value('ok'))).toBe('ok');
  });

  it('does not return an expired value when the reload fails', async () => {
    const { cache, clock } = setup();
    await cache.get('k', value('a'));
    clock.t += 100;
    const error = new Error('down');
    await expect(cache.get('k', () => Promise.reject(error))).rejects.toBe(error);
    expect(await cache.get('k', value('b'))).toBe('b');
  });

  it('invalidate removes a stored value and ignores unknown keys', async () => {
    const { cache } = setup();
    expect(cache.invalidate('missing')).toBeUndefined();
    await cache.get('k', value('a'));
    cache.invalidate('k');
    expect(await cache.get('k', value('b'))).toBe('b');
  });

  it.each(['resolves', 'rejects'])('detaches an invalidated load that %s', async (outcome) => {
    const { cache } = setup();
    const old = deferred<string>();
    const fresh = deferred<string>();
    const a = cache.get('k', old.loader);
    cache.invalidate('k');
    const b = cache.get('k', fresh.loader);
    expect(fresh.loader).toHaveBeenCalledTimes(1);
    if (outcome === 'resolves') {
      old.resolve('old');
      await expect(a).resolves.toBe('old');
    } else {
      old.reject('boom');
      await expect(a).rejects.toBe('boom');
    }
    // The newer load is still the one that later callers join.
    const c = cache.get('k', value('unused'));
    fresh.resolve('new');
    expect(await Promise.all([b, c])).toEqual(['new', 'new']);
    expect(await cache.get('k', value('unused'))).toBe('new');
  });
});
