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
  return { resolve, reject, loader: vi.fn(() => promise) };
}

const of = (value: unknown) => vi.fn(async () => value);

describe('TtlCache', () => {
  it.each([0, -1, NaN, Infinity])('rejects ttlMs %s', (ttlMs) => {
    expect(() => new TtlCache({ ttlMs, now: () => 0 })).toThrow(RangeError);
  });

  it('rejects an empty key without loading', async () => {
    const loader = of(1);
    await expect(setup().cache.get('', loader)).rejects.toThrow(TypeError);
    expect(loader).not.toHaveBeenCalled();
  });

  it.each([1, undefined, null])('stores the value %s', async (value) => {
    const { cache } = setup();
    await cache.get('a', of(value));
    const next = of('other');
    await expect(cache.get('a', next)).resolves.toBe(value);
    expect(next).not.toHaveBeenCalled();
  });

  it('counts age from load end, ignores reads and expires at ttlMs', async () => {
    const { clock, cache } = setup();
    const d = deferred();
    const first = cache.get('a', d.loader);
    clock.time = 1500;
    d.resolve('old');
    await first;
    clock.time = 1599;
    await expect(cache.get('a', of('new'))).resolves.toBe('old');
    clock.time = 1600;
    await expect(cache.get('a', of('new'))).resolves.toBe('new');
  });

  it('shares one load per key and loads keys independently', async () => {
    const { cache } = setup();
    const a = deferred();
    const b = deferred();
    const unused = of('unused');
    const results = Promise.all([
      cache.get('a', a.loader),
      cache.get('a', unused),
      cache.get('b', b.loader),
    ]);
    b.resolve('B');
    a.resolve('A');
    await expect(results).resolves.toEqual(['A', 'A', 'B']);
    expect(unused).not.toHaveBeenCalled();
  });

  it('gives all waiters the same error and does not store it', async () => {
    const { cache } = setup();
    const d = deferred();
    const error = new Error('down');
    const results = Promise.allSettled([cache.get('a', d.loader), cache.get('a', of(0))]);
    d.reject(error);
    for (const result of await results) {
      expect(result.status === 'rejected' && result.reason).toBe(error);
    }
    await expect(cache.get('a', of('ok'))).resolves.toBe('ok');
  });

  it('recovers from a loader that throws synchronously', async () => {
    const { cache } = setup();
    const error = new Error('sync');
    await expect(cache.get('a', () => { throw error; })).rejects.toBe(error);
    await expect(cache.get('a', of('ok'))).resolves.toBe('ok');
  });

  it('never returns an expired value when the reload fails', async () => {
    const { clock, cache } = setup();
    await cache.get('a', of('old'));
    clock.time += 100;
    await expect(cache.get('a', () => Promise.reject('no'))).rejects.toBe('no');
    await expect(cache.get('a', of('new'))).resolves.toBe('new');
  });

  it('forgets a stored value on invalidate and accepts unknown keys', async () => {
    const { cache } = setup();
    await cache.get('a', of(1));
    cache.invalidate('a');
    await expect(cache.get('a', of(2))).resolves.toBe(2);
    expect(cache.invalidate('missing')).toBeUndefined();
  });

  it.each(['resolves', 'rejects'])('detaches an invalidated load that %s', async (outcome) => {
    const { cache } = setup();
    const old = deferred();
    const fresh = deferred();
    const first = Promise.allSettled([cache.get('a', old.loader)]);
    cache.invalidate('a');
    const second = cache.get('a', fresh.loader);
    expect(fresh.loader).toHaveBeenCalledOnce();

    if (outcome === 'resolves') old.resolve('stale');
    else old.reject('stale');
    expect((await first)[0].status).toBe(outcome === 'resolves' ? 'fulfilled' : 'rejected');

    const joined = cache.get('a', of('unused'));
    fresh.resolve('fresh');
    await expect(Promise.all([second, joined])).resolves.toEqual(['fresh', 'fresh']);
    await expect(cache.get('a', of('unused'))).resolves.toBe('fresh');
  });
});
