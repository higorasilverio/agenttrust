import { describe, expect, it, vi } from 'vitest';
import { TtlCache } from '../src/ttl-cache';

function setup<V = string>(ttlMs = 100) {
  const clock = { time: 1000 };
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

const value = (v: string) => vi.fn(async () => v);

describe('TtlCache', () => {
  it.each([0, -1, NaN, Infinity])('rejects ttlMs %s', (ttlMs) => {
    expect(() => new TtlCache({ ttlMs, now: () => 0 })).toThrow(RangeError);
  });

  it('rejects an empty or non-string key without loading', async () => {
    const { cache } = setup();
    const loader = value('a');
    await expect(cache.get('', loader)).rejects.toThrow(TypeError);
    await expect(cache.get(1 as unknown as string, loader)).rejects.toThrow(TypeError);
    expect(loader).not.toHaveBeenCalled();
  });

  it.each([undefined, null, 0, ''])('stores the value %j', async (stored) => {
    const { cache } = setup<unknown>();
    const loader = vi.fn(async () => stored);
    expect(await cache.get('k', loader)).toBe(stored);
    expect(await cache.get('k', loader)).toBe(stored);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('counts age from load completion and expires at exactly ttlMs', async () => {
    const { cache, clock } = setup();
    const load = deferred();
    const first = cache.get('k', load.loader);
    clock.time = 1500;
    load.resolve('old');
    await first;

    clock.time = 1599;
    expect(await cache.get('k', value('new'))).toBe('old');
    clock.time = 1600; // the read at 1599 did not renew the value
    expect(await cache.get('k', value('new'))).toBe('new');
  });

  it('shares one load per key and keeps keys independent', async () => {
    const { cache } = setup();
    const a = deferred();
    const b = deferred();
    const unused = value('x');
    const calls = [cache.get('a', a.loader), cache.get('a', unused), cache.get('b', b.loader)];
    b.resolve('B');
    a.resolve('A');
    expect(await Promise.all(calls)).toEqual(['A', 'A', 'B']);
    expect(unused).not.toHaveBeenCalled();
    expect(a.loader).toHaveBeenCalledTimes(1);
  });

  it('gives all waiters the same error and does not store it', async () => {
    const { cache } = setup();
    const load = deferred();
    const error = { code: 'down' };
    const settled = Promise.allSettled([
      cache.get('k', load.loader),
      cache.get('k', value('x')),
    ]);
    load.reject(error);
    for (const result of await settled) {
      expect(result.status).toBe('rejected');
      expect((result as PromiseRejectedResult).reason).toBe(error);
    }
    expect(await cache.get('k', value('ok'))).toBe('ok');
  });

  it('turns a synchronous loader throw into a rejection', async () => {
    const { cache } = setup();
    const error = new Error('sync');
    await expect(
      cache.get('k', () => {
        throw error;
      }),
    ).rejects.toBe(error);
    expect(await cache.get('k', value('ok'))).toBe('ok');
  });

  it('never returns an expired value when the reload fails', async () => {
    const { cache, clock } = setup();
    await cache.get('k', value('old'));
    clock.time += 100;
    const error = new Error('down');
    await expect(cache.get('k', () => Promise.reject(error))).rejects.toBe(error);
    expect(await cache.get('k', value('new'))).toBe('new');
  });

  it('invalidate removes a stored value and ignores unknown keys', async () => {
    const { cache } = setup();
    expect(cache.invalidate('missing')).toBeUndefined();
    await cache.get('k', value('old'));
    cache.invalidate('k');
    expect(await cache.get('k', value('new'))).toBe('new');
  });

  it.each(['resolves', 'rejects'])(
    'an invalidated load that %s does not affect the newer load',
    async (outcome) => {
      const { cache } = setup();
      const old = deferred();
      const fresh = deferred();
      const waiting = Promise.allSettled([cache.get('k', old.loader)]);
      cache.invalidate('k');
      const next = cache.get('k', fresh.loader);
      expect(fresh.loader).toHaveBeenCalledTimes(1);

      if (outcome === 'resolves') old.resolve('old');
      else old.reject('old');
      expect(await waiting).toMatchObject([
        outcome === 'resolves' ? { value: 'old' } : { reason: 'old' },
      ]);

      const joined = cache.get('k', value('x'));
      fresh.resolve('new');
      expect(await next).toBe('new');
      expect(await joined).toBe('new');
      expect(await cache.get('k', value('x'))).toBe('new');
    },
  );

  it('does not store a load invalidated from inside its own loader', async () => {
    const { cache } = setup();
    await cache.get('k', async () => {
      cache.invalidate('k');
      return 'old';
    });
    expect(await cache.get('k', value('new'))).toBe('new');
  });
});
