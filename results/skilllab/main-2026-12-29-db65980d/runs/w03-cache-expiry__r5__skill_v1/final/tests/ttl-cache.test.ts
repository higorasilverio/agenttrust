import { describe, expect, it, vi } from 'vitest';
import { TtlCache } from '../src/ttl-cache';

function setup<V = string>(ttlMs = 100) {
  const clock = { time: 0 };
  const cache = new TtlCache<V>({ ttlMs, now: () => clock.time });
  return { clock, cache };
}

function deferred<V = string>() {
  let resolve!: (value: V) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<V>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { resolve, reject, loader: vi.fn(() => promise) };
}

const loads = (value: string) => vi.fn(async () => value);

describe('TtlCache', () => {
  it.each([0, -1, NaN, Infinity, -Infinity])('rejects ttlMs %s', (ttlMs) => {
    expect(() => new TtlCache({ ttlMs, now: () => 0 })).toThrow(RangeError);
  });

  it('rejects an empty key without calling the loader', async () => {
    const { cache } = setup();
    const loader = loads('a');
    await expect(cache.get('', loader)).rejects.toThrow(TypeError);
    expect(loader).not.toHaveBeenCalled();
  });

  it('keeps a value until it is ttlMs old, and reads do not renew it', async () => {
    const { cache, clock } = setup();
    await cache.get('k', loads('a'));
    const next = loads('b');
    clock.time = 99;
    expect(await cache.get('k', next)).toBe('a');
    expect(next).not.toHaveBeenCalled();
    clock.time = 100;
    expect(await cache.get('k', next)).toBe('b');
  });

  it('counts age from the end of the load', async () => {
    const { cache, clock } = setup();
    const d = deferred();
    const first = cache.get('k', d.loader);
    clock.time = 500;
    d.resolve('a');
    await first;
    clock.time = 599;
    expect(await cache.get('k', loads('b'))).toBe('a');
  });

  it.each([undefined, null])('stores %s', async (value) => {
    const { cache } = setup<null | undefined>();
    const loader = vi.fn(async () => value);
    expect(await cache.get('k', loader)).toBe(value);
    expect(await cache.get('k', loader)).toBe(value);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('shares a load per key, and keys load independently', async () => {
    const { cache } = setup();
    const a = deferred();
    const other = loads('unused');
    const first = cache.get('a', a.loader);
    const second = cache.get('a', other);
    expect(await cache.get('b', loads('b'))).toBe('b');
    a.resolve('a');
    expect(await Promise.all([first, second])).toEqual(['a', 'a']);
    expect(other).not.toHaveBeenCalled();
  });

  it('gives all waiters the same error and does not store it', async () => {
    const { cache } = setup();
    const d = deferred();
    const error = new Error('down');
    const results = Promise.allSettled([cache.get('k', d.loader), cache.get('k', d.loader)]);
    d.reject(error);
    for (const result of await results) {
      expect(result.status === 'rejected' && result.reason).toBe(error);
    }
    expect(d.loader).toHaveBeenCalledTimes(1);
    expect(await cache.get('k', loads('a'))).toBe('a');
  });

  it('never returns an expired value when the reload fails', async () => {
    const { cache, clock } = setup();
    await cache.get('k', loads('a'));
    clock.time = 100;
    const error = new Error('down');
    await expect(cache.get('k', () => Promise.reject(error))).rejects.toBe(error);
    expect(await cache.get('k', loads('b'))).toBe('b');
  });

  it('invalidate removes a stored value and ignores unknown keys', async () => {
    const { cache } = setup();
    expect(cache.invalidate('missing')).toBeUndefined();
    await cache.get('k', loads('a'));
    cache.invalidate('k');
    expect(await cache.get('k', loads('b'))).toBe('b');
  });

  it.each(['old first', 'new first'])('does not store an invalidated load (%s)', async (order) => {
    const { cache } = setup();
    const old = deferred();
    const fresh = deferred();
    const first = cache.get('k', old.loader);
    cache.invalidate('k');
    const second = cache.get('k', fresh.loader);
    expect(fresh.loader).toHaveBeenCalledTimes(1);
    if (order === 'old first') {
      old.resolve('old');
      await first;
      // The new load is still the one to join.
      const joined = cache.get('k', loads('unused'));
      fresh.resolve('new');
      expect(await joined).toBe('new');
    } else {
      fresh.resolve('new');
      await second;
      old.resolve('old');
    }
    expect(await first).toBe('old');
    expect(await second).toBe('new');
    expect(await cache.get('k', loads('unused'))).toBe('new');
  });
});
