import { describe, expect, it, vi } from 'vitest';
import { TtlCache } from '../src/ttl-cache';

function setup<V = string>(ttlMs = 100) {
  const clock = { time: 1000 };
  const cache = new TtlCache<V>({ ttlMs, now: () => clock.time });
  return { cache, clock };
}

function deferred<V = string>() {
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
    const { cache } = setup<null | undefined>();
    const loader = vi.fn(async () => value);
    expect(await cache.get('k', loader)).toBe(value);
    expect(await cache.get('k', loader)).toBe(value);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('counts age from load end and expires at exactly ttlMs', async () => {
    const { cache, clock } = setup();
    const d = deferred();
    const first = cache.get('k', () => d.promise);
    clock.time = 2000;
    d.resolve('a');
    await first;
    clock.time = 2099;
    expect(await cache.get('k', async () => 'b')).toBe('a');
    clock.time = 2100;
    expect(await cache.get('k', async () => 'b')).toBe('b');
  });

  it('shares one load per key, and loads keys independently', async () => {
    const { cache } = setup();
    const d = deferred();
    const other = vi.fn(async () => 'x');
    const a = cache.get('k', () => d.promise);
    const b = cache.get('k', other);
    expect(await cache.get('j', async () => 'j')).toBe('j');
    d.resolve('a');
    expect(await Promise.all([a, b])).toEqual(['a', 'a']);
    expect(other).not.toHaveBeenCalled();
  });

  it('gives all waiters the same error and does not store it', async () => {
    const { cache } = setup();
    const d = deferred();
    const error = { reason: 'down' };
    const a = cache.get('k', () => d.promise);
    const b = cache.get('k', () => d.promise);
    d.reject(error);
    await Promise.all([
      expect(a).rejects.toBe(error),
      expect(b).rejects.toBe(error),
    ]);
    expect(await cache.get('k', async () => 'ok')).toBe('ok');
  });

  it('does not return an expired value when the reload fails', async () => {
    const { cache, clock } = setup();
    await cache.get('k', async () => 'a');
    clock.time += 100;
    const error = new Error('down');
    await expect(cache.get('k', () => Promise.reject(error))).rejects.toBe(error);
    expect(await cache.get('k', async () => 'b')).toBe('b');
  });

  it('invalidate removes a stored value and ignores unknown keys', async () => {
    const { cache } = setup();
    await cache.get('k', async () => 'a');
    cache.invalidate('k');
    expect(() => cache.invalidate('missing')).not.toThrow();
    expect(await cache.get('k', async () => 'b')).toBe('b');
  });

  it.each(['resolve', 'reject'] as const)(
    'an invalidated load (%s) does not affect the new one',
    async (outcome) => {
      const { cache } = setup();
      const old = deferred();
      const fresh = deferred();
      const a = cache.get('k', () => old.promise);
      cache.invalidate('k');
      const b = cache.get('k', () => fresh.promise);
      if (outcome === 'resolve') {
        old.resolve('old');
        expect(await a).toBe('old');
      } else {
        old.reject('boom');
        await expect(a).rejects.toBe('boom');
      }
      const loader = vi.fn(async () => 'unused');
      const c = cache.get('k', loader);
      fresh.resolve('new');
      expect(await Promise.all([b, c])).toEqual(['new', 'new']);
      expect(await cache.get('k', loader)).toBe('new');
      expect(loader).not.toHaveBeenCalled();
    },
  );
});
