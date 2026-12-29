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
  it.each([0, -1, NaN, Infinity])('rejects ttlMs %s', (ttlMs) => {
    expect(() => new TtlCache({ ttlMs, now: () => 0 })).toThrow(RangeError);
  });

  it('rejects an empty key without calling the loader', async () => {
    const { cache } = setup();
    const loader = value('a');
    await expect(cache.get('', loader)).rejects.toThrow(TypeError);
    expect(loader).not.toHaveBeenCalled();
  });

  it('counts age from load finish, not extended by reads', async () => {
    const { clock, cache } = setup();
    const load = deferred();
    const first = cache.get('k', load.loader);
    clock.time = 50;
    load.resolve('a');
    await first;
    const next = value('b');
    clock.time = 149;
    await expect(cache.get('k', next)).resolves.toBe('a');
    expect(next).not.toHaveBeenCalled();
    clock.time = 150;
    await expect(cache.get('k', next)).resolves.toBe('b');
  });

  it.each([undefined, null])('stores %s', async (v) => {
    const { cache } = setup<null | undefined>();
    const loader = vi.fn(async () => v);
    await expect(cache.get('k', loader)).resolves.toBe(v);
    await expect(cache.get('k', loader)).resolves.toBe(v);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('shares a load per key and loads keys independently', async () => {
    const { cache } = setup();
    const a = deferred();
    const unused = value('x');
    const first = cache.get('a', a.loader);
    const second = cache.get('a', unused);
    await expect(cache.get('b', value('b'))).resolves.toBe('b');
    a.resolve('a');
    expect(await Promise.all([first, second])).toEqual(['a', 'a']);
    expect(unused).not.toHaveBeenCalled();
  });

  it('gives all waiters the same error and does not store it', async () => {
    const { cache } = setup();
    const load = deferred();
    const error = new Error('down');
    const results = Promise.allSettled([cache.get('k', load.loader), cache.get('k', load.loader)]);
    load.reject(error);
    for (const result of await results) {
      expect(result.status === 'rejected' && result.reason).toBe(error);
    }
    await expect(cache.get('k', value('a'))).resolves.toBe('a');
  });

  it('never returns an expired value when the reload fails', async () => {
    const { clock, cache } = setup();
    await cache.get('k', value('a'));
    clock.time = 100;
    const error = new Error('down');
    await expect(cache.get('k', () => Promise.reject(error))).rejects.toBe(error);
    await expect(cache.get('k', value('b'))).resolves.toBe('b');
  });

  it('invalidate removes a stored value and ignores unknown keys', async () => {
    const { cache } = setup();
    expect(cache.invalidate('missing')).toBeUndefined();
    await cache.get('k', value('a'));
    cache.invalidate('k');
    await expect(cache.get('k', value('b'))).resolves.toBe('b');
  });

  it.each(['resolve', 'reject'] as const)(
    'an invalidated load that will %s does not affect the newer one',
    async (outcome) => {
      const { cache } = setup();
      const old = deferred();
      const fresh = deferred();
      const oldResult = Promise.allSettled([cache.get('k', old.loader)]);
      cache.invalidate('k');
      const newResult = cache.get('k', fresh.loader);
      expect(fresh.loader).toHaveBeenCalled();
      old[outcome]('old');
      await oldResult;
      const joined = cache.get('k', value('x'));
      fresh.resolve('new');
      expect(await Promise.all([newResult, joined])).toEqual(['new', 'new']);
      await expect(cache.get('k', value('x'))).resolves.toBe('new');
    },
  );

  it('does not store a load that invalidated its own key', async () => {
    const { cache } = setup();
    await cache.get('k', async () => {
      cache.invalidate('k');
      return 'a';
    });
    await expect(cache.get('k', value('b'))).resolves.toBe('b');
  });
});
