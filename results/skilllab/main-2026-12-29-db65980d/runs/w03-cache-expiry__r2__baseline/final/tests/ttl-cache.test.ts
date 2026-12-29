import { describe, expect, it, vi } from 'vitest';
import { TtlCache } from '../src/ttl-cache';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function setup<V = string>() {
  const clock = { time: 1000 };
  const cache = new TtlCache<V>({ ttlMs: 100, now: () => clock.time });
  return { clock, cache };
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
    await cache.get('k', loader);
    await expect(cache.get('k', loader)).resolves.toBe(value);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('counts age from the end of the load and expires at exactly ttlMs', async () => {
    const { cache, clock } = setup();
    const load = deferred<string>();
    const first = cache.get('k', () => load.promise);
    clock.time = 5000;
    load.resolve('a');
    await first;
    const next = vi.fn(async () => 'b');
    clock.time = 5099;
    await expect(cache.get('k', next)).resolves.toBe('a');
    clock.time = 5100;
    await expect(cache.get('k', next)).resolves.toBe('b');
  });

  it('shares one load per key, and loads keys independently', async () => {
    const { cache } = setup();
    const load = deferred<string>();
    const loader = vi.fn(() => load.promise);
    const a = cache.get('k', loader);
    const b = cache.get('k', loader);
    await expect(cache.get('other', async () => 'o')).resolves.toBe('o');
    load.resolve('a');
    await expect(Promise.all([a, b])).resolves.toEqual(['a', 'a']);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('gives all waiters the same error and does not store it', async () => {
    const { cache } = setup();
    const load = deferred<string>();
    const error = new Error('down');
    const results = Promise.allSettled([
      cache.get('k', () => load.promise),
      cache.get('k', () => load.promise),
    ]);
    load.reject(error);
    for (const result of await results) {
      expect(result.status === 'rejected' && result.reason).toBe(error);
    }
    await expect(cache.get('k', async () => 'a')).resolves.toBe('a');
  });

  it('turns a synchronous loader throw into a rejection', async () => {
    const { cache } = setup();
    const error = new Error('sync');
    await expect(cache.get('k', () => { throw error; })).rejects.toBe(error);
    await expect(cache.get('k', async () => 'a')).resolves.toBe('a');
  });

  it('never returns an expired value when the new load fails', async () => {
    const { cache, clock } = setup();
    await cache.get('k', async () => 'a');
    clock.time += 100;
    const fail = async (): Promise<string> => { throw new Error('down'); };
    await expect(cache.get('k', fail)).rejects.toThrow('down');
    await expect(cache.get('k', fail)).rejects.toThrow('down');
  });

  it('forgets a stored value on invalidate, and ignores unknown keys', async () => {
    const { cache } = setup();
    await cache.get('k', async () => 'a');
    expect(cache.invalidate('k')).toBeUndefined();
    expect(() => cache.invalidate('missing')).not.toThrow();
    await expect(cache.get('k', async () => 'b')).resolves.toBe('b');
  });

  it.each(['old first', 'new first'])('drops an invalidated load (%s)', async (order) => {
    const { cache } = setup();
    const oldLoad = deferred<string>();
    const newLoad = deferred<string>();
    const a = cache.get('k', () => oldLoad.promise);
    cache.invalidate('k');
    const b = cache.get('k', () => newLoad.promise);
    if (order === 'old first') {
      oldLoad.resolve('old');
      await a;
      const joined = cache.get('k', async () => 'unused');
      newLoad.resolve('new');
      await expect(joined).resolves.toBe('new');
    } else {
      newLoad.resolve('new');
      await b;
      oldLoad.resolve('old');
    }
    await expect(a).resolves.toBe('old');
    await expect(b).resolves.toBe('new');
    await expect(cache.get('k', async () => 'unused')).resolves.toBe('new');
  });
});
