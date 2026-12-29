import { describe, expect, it, vi } from 'vitest';
import { TtlCache } from '../src/ttl-cache';

function setup<V>(ttlMs = 100) {
  const clock = { t: 0 };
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
  return { promise, resolve, reject };
}

describe('TtlCache', () => {
  it.each([0, -1, NaN, Infinity])('rejects ttlMs %s', (ttlMs) => {
    expect(() => new TtlCache({ ttlMs, now: () => 0 })).toThrow(RangeError);
  });

  it('rejects an empty key without loading', async () => {
    const { cache } = setup<number>();
    const loader = vi.fn(async () => 1);
    await expect(cache.get('', loader)).rejects.toThrow(TypeError);
    expect(loader).not.toHaveBeenCalled();
  });

  it.each([undefined, null, 0])('stores %s', async (value) => {
    const { cache } = setup<number | null | undefined>();
    const loader = vi.fn(async () => value);
    await cache.get('a', loader);
    await expect(cache.get('a', loader)).resolves.toBe(value);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('counts age from load end and expires at exactly ttlMs', async () => {
    const { cache, clock } = setup<number>();
    const d = deferred<number>();
    const first = cache.get('a', () => d.promise);
    clock.t = 50;
    d.resolve(1);
    await first;
    clock.t = 149;
    await expect(cache.get('a', async () => 2)).resolves.toBe(1);
    clock.t = 150;
    await expect(cache.get('a', async () => 3)).resolves.toBe(3);
  });

  it('shares a load per key, independently across keys', async () => {
    const { cache } = setup<number>();
    const d = deferred<number>();
    const other = vi.fn(async () => 9);
    const a = cache.get('a', () => d.promise);
    const b = cache.get('a', other);
    await expect(cache.get('b', async () => 2)).resolves.toBe(2);
    d.resolve(1);
    expect(await Promise.all([a, b])).toEqual([1, 1]);
    expect(other).not.toHaveBeenCalled();
  });

  it('gives all waiters the same error and does not store it', async () => {
    const { cache } = setup<number>();
    const d = deferred<number>();
    const error = { reason: 'down' };
    const a = cache.get('a', () => d.promise);
    const b = cache.get('a', async () => 0);
    d.reject(error);
    await Promise.all([
      expect(a).rejects.toBe(error),
      expect(b).rejects.toBe(error),
    ]);
    await expect(cache.get('a', async () => 2)).resolves.toBe(2);
  });

  it('never returns an expired value when the reload fails', async () => {
    const { cache, clock } = setup<number>();
    await cache.get('a', async () => 1);
    clock.t = 100;
    const error = new Error('x');
    await expect(cache.get('a', () => Promise.reject(error))).rejects.toBe(error);
    await expect(cache.get('a', async () => 2)).resolves.toBe(2);
  });

  it('invalidate removes a value and ignores unknown keys', async () => {
    const { cache } = setup<number>();
    expect(cache.invalidate('nope')).toBeUndefined();
    await cache.get('a', async () => 1);
    cache.invalidate('a');
    await expect(cache.get('a', async () => 2)).resolves.toBe(2);
  });

  it.each(['resolves', 'fails'])('detaches an invalidated load that %s late', async (outcome) => {
    const { cache } = setup<number>();
    const oldLoad = deferred<number>();
    const newLoad = deferred<number>();
    const a = cache.get('a', () => oldLoad.promise);
    cache.invalidate('a');
    const b = cache.get('a', () => newLoad.promise);
    if (outcome === 'resolves') {
      oldLoad.resolve(1);
      await expect(a).resolves.toBe(1);
    } else {
      oldLoad.reject(new Error('old'));
      await expect(a).rejects.toThrow('old');
    }
    const c = cache.get('a', async () => 3);
    newLoad.resolve(2);
    expect(await Promise.all([b, c])).toEqual([2, 2]);
    await expect(cache.get('a', async () => 4)).resolves.toBe(2);
  });
});
