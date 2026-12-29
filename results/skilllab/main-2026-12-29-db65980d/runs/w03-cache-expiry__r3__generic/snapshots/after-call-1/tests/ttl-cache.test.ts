import { describe, expect, it, vi } from 'vitest';
import { TtlCache } from '../src/ttl-cache';

function setup(ttlMs = 100) {
  const clock = { time: 0 };
  const cache = new TtlCache<unknown>({ ttlMs, now: () => clock.time });
  return { cache, clock };
}

function deferred() {
  let resolve!: (value: unknown) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<unknown>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject, loader: vi.fn(() => promise) };
}

const value = (v: unknown) => vi.fn(async () => v);

describe('TtlCache', () => {
  it.each([0, -1, NaN, Infinity])('rejects ttlMs %s', (ttlMs) => {
    expect(() => new TtlCache({ ttlMs, now: () => 0 })).toThrow(RangeError);
  });

  it.each(['', 1, undefined])('rejects key %s without loading', async (key) => {
    const { cache } = setup();
    const loader = value(1);
    await expect(cache.get(key as string, loader)).rejects.toThrow(TypeError);
    expect(loader).not.toHaveBeenCalled();
  });

  it.each([undefined, null, 0, 'a'])('stores %s', async (v) => {
    const { cache } = setup();
    const loader = value(v);
    expect(await cache.get('k', loader)).toBe(v);
    expect(await cache.get('k', loader)).toBe(v);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('expires at exactly ttlMs after the load finished; reads do not extend it', async () => {
    const { cache, clock } = setup();
    const first = deferred();
    const pending = cache.get('k', first.loader);
    clock.time = 50;
    first.resolve('old');
    await pending;

    clock.time = 149;
    expect(await cache.get('k', value('new'))).toBe('old');
    clock.time = 150;
    expect(await cache.get('k', value('new'))).toBe('new');
  });

  it('shares one load per key and loads keys independently', async () => {
    const { cache } = setup();
    const a = deferred();
    const b = deferred();
    const other = value('unused');
    const results = Promise.all([
      cache.get('a', a.loader),
      cache.get('a', other),
      cache.get('b', b.loader),
    ]);
    b.resolve('B');
    a.resolve('A');
    expect(await results).toEqual(['A', 'A', 'B']);
    expect(other).not.toHaveBeenCalled();
  });

  it('gives every waiter the same error and does not store it', async () => {
    const { cache } = setup();
    const load = deferred();
    const error = new Error('down');
    const results = Promise.allSettled([
      cache.get('k', load.loader),
      cache.get('k', load.loader),
    ]);
    load.reject(error);
    for (const result of await results) {
      expect(result).toEqual({ status: 'rejected', reason: error });
      expect((result as PromiseRejectedResult).reason).toBe(error);
    }
    expect(await cache.get('k', value('ok'))).toBe('ok');
  });

  it('recovers from a loader that throws synchronously', async () => {
    const { cache } = setup();
    const error = new Error('sync');
    await expect(
      cache.get('k', () => {
        throw error;
      }),
    ).rejects.toBe(error);
    expect(await cache.get('k', value('ok'))).toBe('ok');
  });

  it('never returns an expired value when the reload fails', async () => {
    const { cache, clock } = setup();
    await cache.get('k', value('old'));
    clock.time = 100;
    const error = new Error('down');
    await expect(cache.get('k', () => Promise.reject(error))).rejects.toBe(error);
    expect(await cache.get('k', value('new'))).toBe('new');
  });

  it('invalidate removes a stored value and ignores unknown keys', async () => {
    const { cache } = setup();
    expect(cache.invalidate('missing')).toBeUndefined();
    await cache.get('k', value('old'));
    cache.invalidate('k');
    expect(await cache.get('k', value('new'))).toBe('new');
  });

  it.each(['old first', 'new first'])(
    'does not store or join an invalidated load (%s)',
    async (order) => {
      const { cache } = setup();
      const old = deferred();
      const fresh = deferred();
      const before = cache.get('k', old.loader);
      cache.invalidate('k');
      const after = cache.get('k', fresh.loader);

      if (order === 'old first') {
        old.resolve('old');
        await before;
        const joined = cache.get('k', value('unused'));
        fresh.resolve('new');
        expect(await joined).toBe('new');
      } else {
        fresh.resolve('new');
        await after;
        old.resolve('old');
      }

      expect(await before).toBe('old');
      expect(await after).toBe('new');
      expect(await cache.get('k', value('unused'))).toBe('new');
    },
  );
});
