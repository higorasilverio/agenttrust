import { describe, expect, it, vi } from 'vitest';
import { TtlCache } from '../src/ttl-cache';

function setup<V = string>(ttlMs = 100) {
  const clock = { t: 0 };
  const cache = new TtlCache<V>({ ttlMs, now: () => clock.t });
  return { clock, cache };
}

function deferred<V = string>() {
  let resolve!: (value: V) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<V>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { loader: vi.fn(() => promise), resolve, reject };
}

const value = (v: string) => vi.fn(async () => v);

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

  it('counts age from load completion and expires at exactly ttlMs', async () => {
    const { clock, cache } = setup();
    const first = deferred();
    const p = cache.get('k', first.loader);
    clock.t = 50;
    first.resolve('a');
    await p;
    const next = value('b');
    clock.t = 149;
    expect(await cache.get('k', next)).toBe('a');
    expect(next).not.toHaveBeenCalled();
    clock.t = 150;
    expect(await cache.get('k', next)).toBe('b');
  });

  it.each([undefined, null])('stores %s', async (v) => {
    const { cache } = setup<null | undefined>();
    const loader = vi.fn(async () => v);
    expect(await cache.get('k', loader)).toBe(v);
    expect(await cache.get('k', loader)).toBe(v);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('shares a load per key and loads keys independently', async () => {
    const { cache } = setup();
    const a = deferred();
    const other = value('x');
    const p1 = cache.get('a', a.loader);
    const p2 = cache.get('a', other);
    expect(await cache.get('b', value('b'))).toBe('b');
    a.resolve('a');
    expect(await Promise.all([p1, p2])).toEqual(['a', 'a']);
    expect(a.loader).toHaveBeenCalledTimes(1);
    expect(other).not.toHaveBeenCalled();
  });

  it('gives all waiters the same error and does not store it', async () => {
    const { cache } = setup();
    const d = deferred();
    const error = new Error('down');
    const p1 = cache.get('k', d.loader);
    const p2 = cache.get('k', d.loader);
    const results = Promise.allSettled([p1, p2]);
    d.reject(error);
    for (const result of await results) {
      expect(result.status).toBe('rejected');
      expect((result as PromiseRejectedResult).reason).toBe(error);
    }
    expect(await cache.get('k', value('ok'))).toBe('ok');
  });

  it('does not return an expired value when the reload fails', async () => {
    const { clock, cache } = setup();
    await cache.get('k', value('a'));
    clock.t = 100;
    const error = new Error('down');
    await expect(cache.get('k', () => Promise.reject(error))).rejects.toBe(error);
    expect(await cache.get('k', value('b'))).toBe('b');
  });

  it('invalidate removes a stored value and ignores unknown keys', async () => {
    const { cache } = setup();
    expect(() => cache.invalidate('missing')).not.toThrow();
    await cache.get('k', value('a'));
    cache.invalidate('k');
    expect(await cache.get('k', value('b'))).toBe('b');
  });

  it.each(['resolves', 'rejects'])('an invalidated load that %s does not affect the new load', async (outcome) => {
    const { cache } = setup();
    const old = deferred();
    const fresh = deferred();
    const p1 = cache.get('k', old.loader);
    cache.invalidate('k');
    const p2 = cache.get('k', fresh.loader);

    if (outcome === 'resolves') {
      old.resolve('old');
      expect(await p1).toBe('old');
    } else {
      old.reject(new Error('old'));
      await expect(p1).rejects.toThrow('old');
    }

    const joined = cache.get('k', value('unused'));
    fresh.resolve('new');
    expect(await p2).toBe('new');
    expect(await joined).toBe('new');
    expect(await cache.get('k', value('unused'))).toBe('new');
  });

  it('does not let a late old load overwrite a newer value', async () => {
    const { cache } = setup();
    const old = deferred();
    const p1 = cache.get('k', old.loader);
    cache.invalidate('k');
    await cache.get('k', value('new'));
    old.resolve('old');
    await p1;
    expect(await cache.get('k', value('unused'))).toBe('new');
  });
});
