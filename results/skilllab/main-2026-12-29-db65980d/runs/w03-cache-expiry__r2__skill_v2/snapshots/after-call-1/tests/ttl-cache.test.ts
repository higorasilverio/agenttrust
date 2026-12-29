import { describe, expect, it, vi } from 'vitest';
import { TtlCache } from '../src/ttl-cache';

function setup(ttlMs = 100) {
  const clock = { time: 0 };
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

const loads = (value: unknown) => vi.fn(async () => value);

describe('TtlCache', () => {
  it.each([0, -1, NaN, Infinity])('rejects ttlMs %s', (ttlMs) => {
    expect(() => new TtlCache({ ttlMs, now: () => 0 })).toThrow(RangeError);
  });

  it('rejects an empty key without calling the loader', async () => {
    const loader = loads(1);
    await expect(setup().cache.get('', loader)).rejects.toThrow(TypeError);
    expect(loader).not.toHaveBeenCalled();
  });

  it.each([1, undefined, null])('stores the value %s', async (value) => {
    const { cache } = setup();
    await cache.get('a', loads(value));
    const second = loads(2);
    await expect(cache.get('a', second)).resolves.toBe(value);
    expect(second).not.toHaveBeenCalled();
  });

  it('counts age from load finish, and reads do not extend it', async () => {
    const { cache, clock } = setup();
    const first = deferred();
    const pending = cache.get('a', first.loader);
    clock.time = 50;
    first.resolve(1);
    await pending;
    clock.time = 149;
    await expect(cache.get('a', loads(2))).resolves.toBe(1);
    clock.time = 150;
    await expect(cache.get('a', loads(2))).resolves.toBe(2);
  });

  it('shares one load per key and loads keys independently', async () => {
    const { cache } = setup();
    const a = deferred();
    const other = loads('x');
    const one = cache.get('a', a.loader);
    const two = cache.get('a', other);
    await expect(cache.get('b', loads('b'))).resolves.toBe('b');
    a.resolve('a');
    await expect(Promise.all([one, two])).resolves.toEqual(['a', 'a']);
    expect(a.loader).toHaveBeenCalledTimes(1);
    expect(other).not.toHaveBeenCalled();
  });

  it('gives all waiters the same error and does not store it', async () => {
    const { cache } = setup();
    const load = deferred();
    const error = new Error('boom');
    const one = cache.get('a', load.loader);
    const two = cache.get('a', load.loader);
    const assertions = Promise.all([
      expect(one).rejects.toBe(error),
      expect(two).rejects.toBe(error),
    ]);
    load.reject(error);
    await assertions;
    await expect(cache.get('a', loads(2))).resolves.toBe(2);
  });

  it('never returns an expired value when the reload fails', async () => {
    const { cache, clock } = setup();
    await cache.get('a', loads(1));
    clock.time = 100;
    const fail = async () => {
      throw 'down';
    };
    await expect(cache.get('a', fail)).rejects.toBe('down');
    await expect(cache.get('a', loads(2))).resolves.toBe(2);
  });

  it('invalidate removes a stored value and ignores unknown keys', async () => {
    const { cache } = setup();
    expect(cache.invalidate('missing')).toBeUndefined();
    await cache.get('a', loads(1));
    cache.invalidate('a');
    await expect(cache.get('a', loads(2))).resolves.toBe(2);
  });

  it.each(['resolves', 'rejects'])(
    'does not let an invalidated load that %s affect the new load',
    async (outcome) => {
      const { cache } = setup();
      const old = deferred();
      const fresh = deferred();
      const oldResult = cache.get('a', old.loader).catch((e) => e);
      cache.invalidate('a');
      const newResult = cache.get('a', fresh.loader);
      expect(fresh.loader).toHaveBeenCalledTimes(1);

      if (outcome === 'resolves') old.resolve('old');
      else old.reject('old');
      await expect(oldResult).resolves.toBe('old');

      const joined = cache.get('a', loads('unused'));
      fresh.resolve('new');
      await expect(Promise.all([newResult, joined])).resolves.toEqual(['new', 'new']);
      await expect(cache.get('a', loads('unused'))).resolves.toBe('new');
    },
  );
});
