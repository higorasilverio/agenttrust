import { describe, expect, it, vi } from 'vitest';
import { TtlCache } from '../src/ttl-cache';

function setup<V = string>(ttlMs = 100) {
  const clock = { time: 1000 };
  const cache = new TtlCache<V>({ ttlMs, now: () => clock.time });
  return { clock, cache };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('TtlCache', () => {
  it.each([0, -1, NaN, Infinity, -Infinity])('rejects ttlMs %s', (ttlMs) => {
    expect(() => new TtlCache({ ttlMs, now: () => 0 })).toThrow(RangeError);
  });

  it('rejects an empty key without calling the loader', async () => {
    const { cache } = setup();
    const loader = vi.fn(async () => 'a');
    await expect(cache.get('', loader)).rejects.toThrow(TypeError);
    expect(loader).not.toHaveBeenCalled();
  });

  it('counts age from load completion and expires at exactly ttlMs', async () => {
    const { clock, cache } = setup();
    const first = deferred<string>();
    const result = cache.get('k', () => first.promise);
    clock.time = 1500;
    first.resolve('a');
    await expect(result).resolves.toBe('a');

    const loader = vi.fn(async () => 'b');
    clock.time = 1599;
    await expect(cache.get('k', loader)).resolves.toBe('a');
    expect(loader).not.toHaveBeenCalled();
    clock.time = 1600;
    await expect(cache.get('k', loader)).resolves.toBe('b');
  });

  it.each([undefined, null])('stores %s', async (value) => {
    const { cache } = setup<null | undefined>();
    const loader = vi.fn(async () => value);
    await cache.get('k', loader);
    await expect(cache.get('k', loader)).resolves.toBe(value);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('shares one load per key and keeps keys independent', async () => {
    const { cache } = setup();
    const load = deferred<string>();
    const loader = vi.fn(() => load.promise);
    const other = vi.fn(async () => 'x');
    const a = cache.get('k', loader);
    const b = cache.get('k', other);
    await expect(cache.get('j', async () => 'j')).resolves.toBe('j');
    load.resolve('a');
    await expect(Promise.all([a, b])).resolves.toEqual(['a', 'a']);
    expect(loader).toHaveBeenCalledTimes(1);
    expect(other).not.toHaveBeenCalled();
  });

  it('gives every waiter the same error and does not store it', async () => {
    const { cache } = setup();
    const error = new Error('down');
    const load = deferred<string>();
    const a = cache.get('k', () => load.promise);
    const b = cache.get('k', () => load.promise);
    load.reject(error);
    await expect(a).rejects.toBe(error);
    await expect(b).rejects.toBe(error);
    await expect(cache.get('k', async () => 'ok')).resolves.toBe('ok');
  });

  it('turns a synchronous loader throw into a rejection', async () => {
    const { cache } = setup();
    const error = new Error('sync');
    const loader = (): Promise<string> => {
      throw error;
    };
    await expect(cache.get('k', loader)).rejects.toBe(error);
    await expect(cache.get('k', async () => 'ok')).resolves.toBe('ok');
  });

  it('never returns an expired value when the reload fails', async () => {
    const { clock, cache } = setup();
    await cache.get('k', async () => 'a');
    clock.time += 100;
    const error = new Error('down');
    await expect(cache.get('k', () => Promise.reject(error))).rejects.toBe(error);
    await expect(cache.get('k', async () => 'b')).resolves.toBe('b');
  });

  it('invalidate removes a stored value and ignores unknown keys', async () => {
    const { cache } = setup();
    expect(cache.invalidate('missing')).toBeUndefined();
    await cache.get('k', async () => 'a');
    cache.invalidate('k');
    await expect(cache.get('k', async () => 'b')).resolves.toBe('b');
  });

  it.each(['resolves', 'rejects'])(
    'an invalidated load that %s does not affect the newer load',
    async (outcome) => {
      const { cache } = setup();
      const old = deferred<string>();
      const fresh = deferred<string>();
      const a = cache.get('k', () => old.promise);
      cache.invalidate('k');
      const b = cache.get('k', () => fresh.promise);

      const settled = a.then(
        (value) => value,
        (error: unknown) => error,
      );
      if (outcome === 'resolves') old.resolve('old');
      else old.reject('old');
      await expect(settled).resolves.toBe('old');

      const joined = cache.get('k', async () => 'unused');
      fresh.resolve('new');
      await expect(Promise.all([b, joined])).resolves.toEqual(['new', 'new']);
      await expect(cache.get('k', async () => 'unused')).resolves.toBe('new');
    },
  );
});
