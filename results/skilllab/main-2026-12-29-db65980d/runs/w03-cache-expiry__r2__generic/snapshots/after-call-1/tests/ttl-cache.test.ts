import { describe, expect, it, vi } from 'vitest';
import { TtlCache } from '../src/ttl-cache';

function setup<V = string>(ttlMs = 100) {
  const clock = { time: 0 };
  const cache = new TtlCache<V>({ ttlMs, now: () => clock.time });
  return { clock, cache };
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
  it.each([0, -1, NaN, Infinity, -Infinity])('rejects ttlMs %s', (ttlMs) => {
    expect(() => new TtlCache({ ttlMs, now: () => 0 })).toThrow(RangeError);
  });

  it.each(['', 1, undefined])('rejects key %s without loading', async (key) => {
    const { cache } = setup();
    const loader = value('a');
    await expect(cache.get(key as string, loader)).rejects.toThrow(TypeError);
    expect(loader).not.toHaveBeenCalled();
  });

  it('keeps a value until it is exactly ttlMs old, reads not extending it', async () => {
    const { cache, clock } = setup();
    await cache.get('k', value('a'));
    clock.time = 50;
    expect(await cache.get('k', value('b'))).toBe('a');
    clock.time = 99;
    expect(await cache.get('k', value('b'))).toBe('a');
    clock.time = 100;
    expect(await cache.get('k', value('b'))).toBe('b');
  });

  it('counts age from the end of the load', async () => {
    const { cache, clock } = setup();
    const load = deferred();
    const first = cache.get('k', load.loader);
    clock.time = 500;
    load.resolve('a');
    await first;
    clock.time = 599;
    expect(await cache.get('k', value('b'))).toBe('a');
  });

  it.each([undefined, null])('stores %s', async (stored) => {
    const { cache } = setup<null | undefined>();
    const loader = vi.fn(async () => stored);
    expect(await cache.get('k', loader)).toBe(stored);
    expect(await cache.get('k', loader)).toBe(stored);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('shares one load per key and loads keys independently', async () => {
    const { cache } = setup();
    const a = deferred();
    const other = value('other');
    const first = cache.get('a', a.loader);
    const second = cache.get('a', other);
    expect(await cache.get('b', value('b'))).toBe('b');
    a.resolve('a');
    expect(await Promise.all([first, second])).toEqual(['a', 'a']);
    expect(a.loader).toHaveBeenCalledTimes(1);
    expect(other).not.toHaveBeenCalled();
  });

  it('gives every waiter the same error and does not store it', async () => {
    const { cache } = setup();
    const load = deferred();
    const error = { reason: 'down' };
    const results = Promise.allSettled([cache.get('k', load.loader), cache.get('k', load.loader)]);
    load.reject(error);
    for (const result of await results) {
      expect(result.status).toBe('rejected');
      expect((result as PromiseRejectedResult).reason).toBe(error);
    }
    expect(await cache.get('k', value('b'))).toBe('b');
  });

  it('does not return an expired value when the reload fails', async () => {
    const { cache, clock } = setup();
    await cache.get('k', value('a'));
    clock.time = 100;
    const error = new Error('down');
    await expect(cache.get('k', () => Promise.reject(error))).rejects.toBe(error);
    expect(await cache.get('k', value('b'))).toBe('b');
  });

  it('invalidates a stored value and ignores unknown keys', async () => {
    const { cache } = setup();
    expect(cache.invalidate('missing')).toBeUndefined();
    await cache.get('k', value('a'));
    cache.invalidate('k');
    expect(await cache.get('k', value('b'))).toBe('b');
  });

  it.each(['resolves', 'fails'])('detaches an invalidated load that %s', async (outcome) => {
    const { cache } = setup();
    const old = deferred();
    const fresh = deferred();
    const waiting = Promise.allSettled([cache.get('k', old.loader)]);
    cache.invalidate('k');
    const next = cache.get('k', fresh.loader);

    if (outcome === 'resolves') old.resolve('old');
    else old.reject('old');
    const [settled] = await waiting;
    expect(settled).toMatchObject(outcome === 'resolves' ? { value: 'old' } : { reason: 'old' });

    // The new load is still the one in progress.
    const joined = cache.get('k', value('unused'));
    fresh.resolve('new');
    expect(await Promise.all([next, joined])).toEqual(['new', 'new']);
    expect(await cache.get('k', value('unused'))).toBe('new');
  });

  it('does not let a late old load overwrite a newer value', async () => {
    const { cache } = setup();
    const old = deferred();
    const first = cache.get('k', old.loader);
    cache.invalidate('k');
    await cache.get('k', value('new'));
    old.resolve('old');
    expect(await first).toBe('old');
    expect(await cache.get('k', value('unused'))).toBe('new');
  });
});
