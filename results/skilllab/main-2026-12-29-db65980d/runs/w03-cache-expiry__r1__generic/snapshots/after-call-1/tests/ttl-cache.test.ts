import { describe, expect, it, vi } from 'vitest';
import { TtlCache } from '../src/ttl-cache';

function setup<V = string>(ttlMs = 100) {
  const clock = { time: 0 };
  return { clock, cache: new TtlCache<V>({ ttlMs, now: () => clock.time }) };
}

function deferred() {
  let resolve!: (value: string) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<string>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { resolve, reject, loader: vi.fn(() => promise) };
}

const value = (v: string) => vi.fn(async () => v);

describe('TtlCache', () => {
  it.each([0, -1, NaN, Infinity])('rejects ttlMs %s', (ttlMs) => {
    expect(() => new TtlCache({ ttlMs, now: () => 0 })).toThrow(RangeError);
  });

  it.each(['', 1 as unknown as string])('rejects key %j without loading', async (key) => {
    const { cache } = setup();
    const loader = value('a');
    await expect(cache.get(key, loader)).rejects.toThrow(TypeError);
    expect(loader).not.toHaveBeenCalled();
  });

  it('counts age from load end and expires at exactly ttlMs', async () => {
    const { cache, clock } = setup();
    const load = deferred();
    const first = cache.get('k', load.loader);
    clock.time = 50;
    load.resolve('a');
    await first;
    const next = value('b');
    clock.time = 149;
    expect(await cache.get('k', next)).toBe('a');
    expect(next).not.toHaveBeenCalled();
    clock.time = 150;
    expect(await cache.get('k', next)).toBe('b');
  });

  it.each([undefined, null])('stores %s', async (stored) => {
    const { cache } = setup<null | undefined>();
    const loader = vi.fn(async () => stored);
    await cache.get('k', loader);
    expect(await cache.get('k', loader)).toBe(stored);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('shares a load per key and keeps keys independent', async () => {
    const { cache } = setup();
    const load = deferred();
    const other = value('x');
    const a = cache.get('k', load.loader);
    const b = cache.get('k', other);
    expect(await cache.get('j', value('j'))).toBe('j');
    load.resolve('a');
    expect(await Promise.all([a, b])).toEqual(['a', 'a']);
    expect(load.loader).toHaveBeenCalledTimes(1);
    expect(other).not.toHaveBeenCalled();
  });

  it('gives all waiters the same error and does not store it', async () => {
    const { cache } = setup();
    const load = deferred();
    const error = new Error('boom');
    const results = Promise.allSettled([
      cache.get('k', load.loader),
      cache.get('k', load.loader),
    ]);
    load.reject(error);
    for (const r of await results) {
      expect(r.status === 'rejected' && r.reason).toBe(error);
    }
    expect(await cache.get('k', value('b'))).toBe('b');
  });

  it('handles a loader that throws synchronously', async () => {
    const { cache } = setup();
    const error = new Error('sync');
    const broken = (): Promise<string> => {
      throw error;
    };
    await expect(cache.get('k', broken)).rejects.toBe(error);
    expect(await cache.get('k', value('b'))).toBe('b');
  });

  it('never returns an expired value when the reload fails', async () => {
    const { cache, clock } = setup();
    await cache.get('k', value('a'));
    clock.time = 100;
    await expect(cache.get('k', () => Promise.reject('no'))).rejects.toBe('no');
    expect(await cache.get('k', value('b'))).toBe('b');
  });

  it('invalidates a stored value and ignores unknown keys', async () => {
    const { cache } = setup();
    await cache.get('k', value('a'));
    expect(cache.invalidate('missing')).toBeUndefined();
    cache.invalidate('k');
    expect(await cache.get('k', value('b'))).toBe('b');
  });

  it.each(['resolves', 'rejects'])('detaches an invalidated load that %s', async (outcome) => {
    const { cache } = setup();
    const old = deferred();
    const fresh = deferred();
    const a = cache.get('k', old.loader).catch((e: unknown) => e);
    cache.invalidate('k');
    const b = cache.get('k', fresh.loader);
    if (outcome === 'resolves') old.resolve('old');
    else old.reject('old');
    expect(await a).toBe('old');
    const c = cache.get('k', value('unused'));
    fresh.resolve('new');
    expect(await Promise.all([b, c])).toEqual(['new', 'new']);
    expect(await cache.get('k', value('unused'))).toBe('new');
  });
});
