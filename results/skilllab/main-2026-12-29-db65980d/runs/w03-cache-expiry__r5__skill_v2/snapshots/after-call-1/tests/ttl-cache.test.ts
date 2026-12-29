import { describe, expect, it, vi } from 'vitest';
import { TtlCache } from '../src/ttl-cache';

function setup<V = string>(ttlMs = 100) {
  const clock = { time: 0 };
  const cache = new TtlCache<V>({ ttlMs, now: () => clock.time });
  return { cache, clock };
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

  it('rejects an empty key without loading', async () => {
    const { cache } = setup();
    const loader = value('a');
    await expect(cache.get('', loader)).rejects.toThrow(TypeError);
    expect(loader).not.toHaveBeenCalled();
  });

  it('ages from load completion and expires at exactly ttlMs', async () => {
    const { cache, clock } = setup();
    const d = deferred();
    const first = cache.get('k', d.loader);
    clock.time = 50;
    d.resolve('a');
    await first;
    const next = value('b');
    clock.time = 149;
    expect(await cache.get('k', next)).toBe('a');
    expect(next).not.toHaveBeenCalled();
    clock.time = 150;
    expect(await cache.get('k', next)).toBe('b');
  });

  it.each([undefined, null])('stores %s', async (v) => {
    const { cache } = setup<null | undefined>();
    const loader = vi.fn(async () => v);
    expect(await cache.get('k', loader)).toBe(v);
    expect(await cache.get('k', loader)).toBe(v);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('shares a load per key and loads keys independently', async () => {
    const { cache } = setup();
    const a = deferred();
    const other = value('x');
    const first = cache.get('a', a.loader);
    const second = cache.get('a', other);
    expect(await cache.get('b', value('b'))).toBe('b');
    a.resolve('a');
    expect(await Promise.all([first, second])).toEqual(['a', 'a']);
    expect(other).not.toHaveBeenCalled();
  });

  it('gives every waiter the same error and does not store it', async () => {
    const { cache } = setup();
    const d = deferred();
    const error = new Error('down');
    const first = cache.get('k', d.loader);
    const second = cache.get('k', d.loader);
    d.reject(error);
    await expect(first).rejects.toBe(error);
    await expect(second).rejects.toBe(error);
    expect(await cache.get('k', value('ok'))).toBe('ok');
  });

  it('handles a loader that throws synchronously', async () => {
    const { cache } = setup();
    const error = new Error('sync');
    const broken = (): Promise<string> => {
      throw error;
    };
    await expect(cache.get('k', broken)).rejects.toBe(error);
    expect(await cache.get('k', value('ok'))).toBe('ok');
  });

  it('never returns an expired value when the reload fails', async () => {
    const { cache, clock } = setup();
    await cache.get('k', value('a'));
    clock.time = 100;
    const error = new Error('down');
    await expect(cache.get('k', () => Promise.reject(error))).rejects.toBe(error);
    expect(await cache.get('k', value('b'))).toBe('b');
  });

  it('invalidate forgets a stored value and ignores unknown keys', async () => {
    const { cache } = setup();
    expect(cache.invalidate('missing')).toBeUndefined();
    await cache.get('k', value('a'));
    cache.invalidate('k');
    expect(await cache.get('k', value('b'))).toBe('b');
  });

  it('does not store or join an invalidated load that finishes first', async () => {
    const { cache } = setup();
    const old = deferred();
    const fresh = deferred();
    const first = cache.get('k', old.loader);
    cache.invalidate('k');
    const second = cache.get('k', fresh.loader);
    expect(fresh.loader).toHaveBeenCalledTimes(1);
    old.resolve('old');
    expect(await first).toBe('old');
    const joined = cache.get('k', value('unused'));
    fresh.resolve('new');
    expect(await Promise.all([second, joined])).toEqual(['new', 'new']);
  });

  it('does not let an invalidated load that finishes last overwrite', async () => {
    const { cache } = setup();
    const old = deferred();
    const first = cache.get('k', old.loader);
    cache.invalidate('k');
    expect(await cache.get('k', value('new'))).toBe('new');
    old.resolve('old');
    expect(await first).toBe('old');
    expect(await cache.get('k', value('unused'))).toBe('new');
  });

  it('keeps the new load when an invalidated load fails', async () => {
    const { cache } = setup();
    const old = deferred();
    const fresh = deferred();
    const first = cache.get('k', old.loader);
    cache.invalidate('k');
    const second = cache.get('k', fresh.loader);
    old.reject(new Error('old'));
    await expect(first).rejects.toThrow('old');
    const joined = cache.get('k', value('unused'));
    fresh.resolve('new');
    expect(await Promise.all([second, joined])).toEqual(['new', 'new']);
  });
});
