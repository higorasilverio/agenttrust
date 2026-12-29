import { describe, expect, it, vi } from 'vitest';
import { TtlCache } from '../src/ttl-cache';

function setup(ttlMs = 100) {
  const clock = { t: 0 };
  const cache = new TtlCache<unknown>({ ttlMs, now: () => clock.t });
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

describe('TtlCache', () => {
  it.each([0, -1, NaN, Infinity])('rejects ttlMs %s', (ttlMs) => {
    expect(() => new TtlCache({ ttlMs, now: () => 0 })).toThrow(RangeError);
  });

  it('rejects an empty key without calling the loader', async () => {
    const { cache } = setup();
    const loader = vi.fn(async () => 1);
    await expect(cache.get('', loader)).rejects.toThrow(TypeError);
    expect(loader).not.toHaveBeenCalled();
  });

  it('measures age from load completion and expires at exactly ttlMs', async () => {
    const { cache, clock } = setup();
    const first = deferred();
    const p = cache.get('k', first.loader);
    clock.t = 50;
    first.resolve('a');
    await p;

    const next = vi.fn(async () => 'b');
    clock.t = 149;
    expect(await cache.get('k', next)).toBe('a');
    expect(next).not.toHaveBeenCalled();
    clock.t = 150;
    expect(await cache.get('k', next)).toBe('b');
  });

  it.each([undefined, null])('stores %s', async (value) => {
    const { cache } = setup();
    const loader = vi.fn(async () => value);
    await cache.get('k', loader);
    expect(await cache.get('k', loader)).toBe(value);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('shares a load per key and keeps keys independent', async () => {
    const { cache } = setup();
    const a = deferred();
    const other = vi.fn(async () => 'x');
    const p1 = cache.get('a', a.loader);
    const p2 = cache.get('a', other);
    expect(await cache.get('b', async () => 'b')).toBe('b');
    a.resolve('a');
    expect(await Promise.all([p1, p2])).toEqual(['a', 'a']);
    expect(a.loader).toHaveBeenCalledTimes(1);
    expect(other).not.toHaveBeenCalled();
  });

  it('gives all waiters the same error and does not store it', async () => {
    const { cache } = setup();
    const load = deferred();
    const error = new Error('down');
    const results = Promise.allSettled([
      cache.get('k', load.loader),
      cache.get('k', load.loader),
    ]);
    load.reject(error);
    for (const r of await results) {
      expect(r.status === 'rejected' && r.reason).toBe(error);
    }
    expect(await cache.get('k', async () => 'ok')).toBe('ok');
  });

  it('turns a synchronous loader throw into a rejection', async () => {
    const { cache } = setup();
    const error = new Error('sync');
    await expect(
      cache.get('k', () => {
        throw error;
      }),
    ).rejects.toBe(error);
  });

  it('never returns an expired value when the reload fails', async () => {
    const { cache, clock } = setup();
    await cache.get('k', async () => 'old');
    clock.t = 100;
    const fail = async () => {
      throw new Error('down');
    };
    await expect(cache.get('k', fail)).rejects.toThrow('down');
    await expect(cache.get('k', fail)).rejects.toThrow('down');
  });

  it('forgets a stored value on invalidate', async () => {
    const { cache } = setup();
    await cache.get('k', async () => 'old');
    cache.invalidate('k');
    cache.invalidate('missing');
    expect(await cache.get('k', async () => 'new')).toBe('new');
  });

  it.each(['resolve', 'reject'] as const)(
    'detaches an invalidated load that later settles by %s',
    async (outcome) => {
      const { cache } = setup();
      const old = deferred();
      const fresh = deferred();
      const oldResult = cache.get('k', old.loader).catch((e: unknown) => e);
      cache.invalidate('k');
      const newResult = cache.get('k', fresh.loader);
      old[outcome]('old');
      expect(await oldResult).toBe('old');
      const joined = cache.get('k', async () => 'unused');
      fresh.resolve('new');
      expect(await Promise.all([newResult, joined])).toEqual(['new', 'new']);
      expect(await cache.get('k', async () => 'unused')).toBe('new');
    },
  );
});
