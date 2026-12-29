import { describe, expect, it, vi } from 'vitest';
import { TtlCache } from '../src/ttl-cache';

function setup<V = string>(ttlMs = 100) {
  const clock = { time: 1000 };
  const cache = new TtlCache<V>({ ttlMs, now: () => clock.time });
  return { cache, clock };
}

function deferred<V>() {
  let resolve!: (value: V) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<V>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('TtlCache', () => {
  it.each([0, -1, NaN, Infinity])('rejects ttlMs %s', (ttlMs) => {
    expect(() => new TtlCache({ ttlMs, now: () => 0 })).toThrow(RangeError);
  });

  it('rejects an empty key without calling the loader', async () => {
    const { cache } = setup();
    const loader = vi.fn(async () => 'a');
    await expect(cache.get('', loader)).rejects.toThrow(TypeError);
    expect(loader).not.toHaveBeenCalled();
  });

  it.each([undefined, null])('stores %s', async (value) => {
    const { cache } = setup<unknown>();
    const loader = vi.fn(async () => value);
    await expect(cache.get('k', loader)).resolves.toBe(value);
    await expect(cache.get('k', loader)).resolves.toBe(value);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('counts age from the end of the load and expires at exactly ttlMs', async () => {
    const { cache, clock } = setup();
    const d = deferred<string>();
    const first = cache.get('k', () => d.promise);
    clock.time = 1500;
    d.resolve('old');
    await first;

    const next = vi.fn(async () => 'new');
    clock.time = 1599;
    await expect(cache.get('k', next)).resolves.toBe('old');
    clock.time = 1600;
    await expect(cache.get('k', next)).resolves.toBe('new');
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('shares one load per key and loads keys independently', async () => {
    const { cache } = setup();
    const d = deferred<string>();
    const loader = vi.fn(() => d.promise);
    const other = vi.fn(async () => 'x');
    const a = cache.get('k', loader);
    const b = cache.get('k', other);
    await expect(cache.get('j', async () => 'j')).resolves.toBe('j');
    d.resolve('v');
    await expect(Promise.all([a, b])).resolves.toEqual(['v', 'v']);
    expect(loader).toHaveBeenCalledTimes(1);
    expect(other).not.toHaveBeenCalled();
  });

  it('gives every waiter the same error and does not store it', async () => {
    const { cache } = setup();
    const d = deferred<string>();
    const error = new Error('boom');
    const a = cache.get('k', () => d.promise);
    const b = cache.get('k', () => d.promise);
    const results = Promise.allSettled([a, b]);
    d.reject(error);
    for (const result of await results) {
      expect(result.status).toBe('rejected');
      expect((result as PromiseRejectedResult).reason).toBe(error);
    }
    await expect(cache.get('k', async () => 'ok')).resolves.toBe('ok');
  });

  it('never returns an expired value when the new load fails', async () => {
    const { cache, clock } = setup();
    await cache.get('k', async () => 'old');
    clock.time += 100;
    await expect(cache.get('k', () => Promise.reject('down'))).rejects.toBe('down');
    await expect(cache.get('k', async () => 'new')).resolves.toBe('new');
  });

  it('forgets a stored value on invalidate and ignores unknown keys', async () => {
    const { cache } = setup();
    expect(() => cache.invalidate('missing')).not.toThrow();
    await cache.get('k', async () => 'old');
    cache.invalidate('k');
    await expect(cache.get('k', async () => 'new')).resolves.toBe('new');
  });

  it.each(['resolves', 'rejects'])(
    'keeps the new load when an invalidated one %s',
    async (outcome) => {
      const { cache } = setup();
      const stale = deferred<string>();
      const fresh = deferred<string>();
      const a = cache.get('k', () => stale.promise);
      const settled = Promise.allSettled([a]);
      cache.invalidate('k');
      const b = cache.get('k', () => fresh.promise);

      if (outcome === 'resolves') stale.resolve('stale');
      else stale.reject('stale');
      const [result] = await settled;
      expect(result).toMatchObject(
        outcome === 'resolves' ? { value: 'stale' } : { reason: 'stale' },
      );

      const unused = vi.fn(async () => 'unused');
      const c = cache.get('k', unused);
      fresh.resolve('fresh');
      await expect(Promise.all([b, c])).resolves.toEqual(['fresh', 'fresh']);
      await expect(cache.get('k', unused)).resolves.toBe('fresh');
      expect(unused).not.toHaveBeenCalled();
    },
  );
});
