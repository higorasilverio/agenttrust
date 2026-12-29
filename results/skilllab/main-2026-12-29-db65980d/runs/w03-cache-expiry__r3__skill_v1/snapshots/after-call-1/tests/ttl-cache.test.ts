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
  it.each([0, -1, NaN, Infinity, -Infinity])('rejects ttlMs %s', (ttlMs) => {
    expect(() => new TtlCache({ ttlMs, now: () => 0 })).toThrow(RangeError);
  });

  it.each(['', 1, undefined])('rejects key %j without loading', async (key) => {
    const { cache } = setup();
    const loader = loads(1);
    await expect(cache.get(key as string, loader)).rejects.toThrow(TypeError);
    expect(loader).not.toHaveBeenCalled();
  });

  it.each([undefined, null, 0, 'a'])('stores %j', async (value) => {
    const { cache } = setup();
    await expect(cache.get('k', loads(value))).resolves.toBe(value);
    const next = loads('other');
    await expect(cache.get('k', next)).resolves.toBe(value);
    expect(next).not.toHaveBeenCalled();
  });

  it('counts age from load finish, unaffected by reads, and expires at ttlMs', async () => {
    const { cache, clock } = setup();
    const d = deferred();
    const first = cache.get('k', d.loader);
    clock.time = 500;
    d.resolve(1);
    await first;
    clock.time = 599;
    await expect(cache.get('k', loads(2))).resolves.toBe(1);
    clock.time = 600;
    await expect(cache.get('k', loads(3))).resolves.toBe(3);
  });

  it('shares one load per key and loads keys independently', async () => {
    const { cache } = setup();
    const a = deferred();
    const other = loads('x');
    const p1 = cache.get('a', a.loader);
    const p2 = cache.get('a', other);
    await expect(cache.get('b', loads('b'))).resolves.toBe('b');
    a.resolve('a');
    expect(await Promise.all([p1, p2])).toEqual(['a', 'a']);
    expect(a.loader).toHaveBeenCalledTimes(1);
    expect(other).not.toHaveBeenCalled();
  });

  it('gives every waiter the same error and does not store it', async () => {
    const { cache } = setup();
    const d = deferred();
    const error = { code: 'boom' };
    const first = cache.get('k', d.loader);
    const second = cache.get('k', d.loader);
    const results = Promise.allSettled([first, second]);
    d.reject(error);
    for (const result of await results) {
      expect(result.status === 'rejected' && result.reason).toBe(error);
    }
    await expect(cache.get('k', loads(1))).resolves.toBe(1);
  });

  it('never returns an expired value when the reload fails', async () => {
    const { cache, clock } = setup();
    await cache.get('k', loads(1));
    clock.time = 100;
    const fail = () => Promise.reject(new Error('down'));
    await expect(cache.get('k', fail)).rejects.toThrow('down');
    await expect(cache.get('k', loads(2))).resolves.toBe(2);
  });

  it('invalidates a stored value and ignores unknown keys', async () => {
    const { cache } = setup();
    expect(cache.invalidate('missing')).toBeUndefined();
    await cache.get('k', loads(1));
    cache.invalidate('k');
    await expect(cache.get('k', loads(2))).resolves.toBe(2);
  });

  it.each(['resolves', 'fails'])('detaches an invalidated load that %s late', async (outcome) => {
    const { cache } = setup();
    const old = deferred();
    const fresh = deferred();
    const oldResult = Promise.allSettled([cache.get('k', old.loader)]);
    cache.invalidate('k');
    const newResult = cache.get('k', fresh.loader);
    if (outcome === 'resolves') old.resolve('old');
    else old.reject('old');
    const [settled] = await oldResult;
    expect(settled.status === 'fulfilled' ? settled.value : settled.reason).toBe('old');
    const joined = cache.get('k', loads('unused'));
    fresh.resolve('new');
    expect(await Promise.all([newResult, joined])).toEqual(['new', 'new']);
    await expect(cache.get('k', loads('unused'))).resolves.toBe('new');
  });

  it('does not store a load invalidated from inside its loader', async () => {
    const { cache } = setup();
    await cache.get('k', async () => {
      cache.invalidate('k');
      return 1;
    });
    await expect(cache.get('k', loads(2))).resolves.toBe(2);
  });
});
