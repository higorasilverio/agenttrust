import { describe, expect, it, vi } from 'vitest';
import { TtlCache } from '../src/ttl-cache';

function setup(ttlMs = 100) {
  const clock = { time: 1000 };
  const cache = new TtlCache<unknown>({ ttlMs, now: () => clock.time });
  return { clock, cache };
}

function deferred() {
  let resolve!: (value: unknown) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<unknown>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const loaderOf = (value: unknown) => vi.fn(async () => value);

describe('TtlCache', () => {
  it.each([0, -1, NaN, Infinity])('rejects ttlMs %s', (ttlMs) => {
    expect(() => new TtlCache({ ttlMs, now: () => 0 })).toThrow(RangeError);
  });

  it('rejects an empty or non-string key without calling the loader', async () => {
    const { cache } = setup();
    const loader = loaderOf(1);
    await expect(cache.get('', loader)).rejects.toThrow(TypeError);
    await expect(cache.get(5 as unknown as string, loader)).rejects.toThrow(TypeError);
    expect(loader).not.toHaveBeenCalled();
  });

  it.each([1, undefined, null])('stores the value %s', async (value) => {
    const { cache } = setup();
    const loader = loaderOf(value);
    expect(await cache.get('a', loader)).toBe(value);
    expect(await cache.get('a', loader)).toBe(value);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('expires a value exactly ttlMs old, and reading does not renew it', async () => {
    const { cache, clock } = setup();
    await cache.get('a', loaderOf('old'));
    clock.time += 99;
    expect(await cache.get('a', loaderOf('new'))).toBe('old');
    clock.time += 1;
    expect(await cache.get('a', loaderOf('new'))).toBe('new');
  });

  it('counts age from the end of the load', async () => {
    const { cache, clock } = setup();
    const load = deferred();
    const first = cache.get('a', () => load.promise);
    clock.time += 500;
    load.resolve('v');
    await first;
    clock.time += 99;
    expect(await cache.get('a', loaderOf('other'))).toBe('v');
  });

  it('shares one load per key and keeps keys independent', async () => {
    const { cache } = setup();
    const load = deferred();
    const loader = vi.fn(() => load.promise);
    const unused = loaderOf('unused');
    const first = cache.get('a', loader);
    const second = cache.get('a', unused);
    expect(await cache.get('b', loaderOf('b'))).toBe('b');
    load.resolve('a');
    expect(await Promise.all([first, second])).toEqual(['a', 'a']);
    expect(loader).toHaveBeenCalledTimes(1);
    expect(unused).not.toHaveBeenCalled();
  });

  it('gives all waiters the same error and does not store it', async () => {
    const { cache } = setup();
    const load = deferred();
    const error = new Error('boom');
    const first = cache.get('a', () => load.promise);
    const second = cache.get('a', loaderOf('unused'));
    load.reject(error);
    await expect(first).rejects.toBe(error);
    await expect(second).rejects.toBe(error);
    expect(await cache.get('a', loaderOf('ok'))).toBe('ok');
  });

  it('handles a loader that throws synchronously', async () => {
    const { cache } = setup();
    const error = new Error('sync');
    await expect(
      cache.get('a', () => {
        throw error;
      }),
    ).rejects.toBe(error);
    expect(await cache.get('a', loaderOf('ok'))).toBe('ok');
  });

  it('never returns an expired value when the reload fails', async () => {
    const { cache, clock } = setup();
    await cache.get('a', loaderOf('old'));
    clock.time += 100;
    const error = new Error('down');
    await expect(cache.get('a', () => Promise.reject(error))).rejects.toBe(error);
    expect(await cache.get('a', loaderOf('new'))).toBe('new');
  });

  it('invalidate removes a stored value and ignores unknown keys', async () => {
    const { cache } = setup();
    expect(cache.invalidate('missing')).toBeUndefined();
    await cache.get('a', loaderOf('old'));
    cache.invalidate('a');
    expect(await cache.get('a', loaderOf('new'))).toBe('new');
  });

  it.each(['old first', 'new first'])(
    'does not store or join an invalidated load (%s)',
    async (order) => {
      const { cache } = setup();
      const oldLoad = deferred();
      const newLoad = deferred();
      const first = cache.get('a', () => oldLoad.promise);
      cache.invalidate('a');
      const second = cache.get('a', () => newLoad.promise);
      if (order === 'old first') {
        oldLoad.resolve('old');
        await first;
        // The new load must still be shared after the old one settles.
        const joined = cache.get('a', loaderOf('unused'));
        newLoad.resolve('new');
        expect(await joined).toBe('new');
      } else {
        newLoad.resolve('new');
        await second;
        oldLoad.resolve('old');
      }
      expect(await first).toBe('old');
      expect(await second).toBe('new');
      expect(await cache.get('a', loaderOf('unused'))).toBe('new');
    },
  );
});
