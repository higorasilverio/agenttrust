import { describe, it, expect, vi } from 'vitest';
import { createCache } from '../src/index';

const clock = () => {
  let t = 0;
  return { now: () => t, set: (n: number) => { t = n; } };
};

describe('concurrency and failures', () => {
  it('calls loader once for concurrent gets of same key', async () => {
    const loader = vi.fn(async (k: string) => k);
    const cache = createCache(loader, { ttlMs: 100 });
    const r = await Promise.all([cache.get('a'), cache.get('a'), cache.get('a')]);
    expect(r).toEqual(['a', 'a', 'a']);
    expect(loader).toHaveBeenCalledTimes(1);
  });
  it('does not share loads across different keys', async () => {
    const loader = vi.fn(async (k: string) => k);
    const cache = createCache(loader, { ttlMs: 100 });
    await Promise.all([cache.get('a'), cache.get('b')]);
    expect(loader).toHaveBeenCalledTimes(2);
  });
  it('propagates errors to all concurrent callers and retries next time', async () => {
    let fail = true;
    const loader = vi.fn(async () => {
      if (fail) throw new Error('boom');
      return 'ok';
    });
    const cache = createCache(loader, { ttlMs: 100 });
    const rs = await Promise.allSettled([cache.get('a'), cache.get('a')]);
    expect(rs.map((r) => r.status)).toEqual(['rejected', 'rejected']);
    expect(loader).toHaveBeenCalledTimes(1);
    fail = false;
    expect(await cache.get('a')).toBe('ok');
    expect(loader).toHaveBeenCalledTimes(2);
  });
});

describe('invalidate', () => {
  it('forces reload of a cached value', async () => {
    let n = 0;
    const loader = vi.fn(async () => ++n);
    const cache = createCache(loader, { ttlMs: 1000 });
    expect(await cache.get('a')).toBe(1);
    cache.invalidate('a');
    expect(await cache.get('a')).toBe(2);
  });
  it('only affects the given key', async () => {
    const loader = vi.fn(async (k: string) => k);
    const cache = createCache(loader, { ttlMs: 1000 });
    await cache.get('a');
    await cache.get('b');
    cache.invalidate('a');
    await cache.get('b');
    expect(loader).toHaveBeenCalledTimes(2);
  });
  it('does not serve or store a value from a load started before invalidate', async () => {
    const resolvers: Array<(v: string) => void> = [];
    const loader = vi.fn(() => new Promise<string>((res) => { resolvers.push(res); }));
    const cache = createCache(loader, { ttlMs: 1000 });
    const old = cache.get('a');
    cache.invalidate('a');
    const fresh = cache.get('a');
    expect(loader).toHaveBeenCalledTimes(2);
    resolvers[1]('new');
    expect(await fresh).toBe('new');
    resolvers[0]('old'); // stale load finishes last
    await old;
    expect(await cache.get('a')).toBe('new');
    expect(loader).toHaveBeenCalledTimes(2);
  });
  it('stale load finishing alone is not cached', async () => {
    const resolvers: Array<(v: string) => void> = [];
    const loader = vi.fn(() => new Promise<string>((res) => { resolvers.push(res); }));
    const cache = createCache(loader, { ttlMs: 1000 });
    const old = cache.get('a');
    cache.invalidate('a');
    resolvers[0]('old');
    await old;
    const next = cache.get('a');
    resolvers[1]('new');
    expect(await next).toBe('new');
  });
  it('stale failure does not clear a newer in-flight load', async () => {
    const resolvers: Array<{ res: (v: string) => void; rej: (e: Error) => void }> = [];
    const loader = vi.fn(() => new Promise<string>((res, rej) => { resolvers.push({ res, rej }); }));
    const cache = createCache(loader, { ttlMs: 1000 });
    const old = cache.get('a');
    cache.invalidate('a');
    const fresh = cache.get('a');
    resolvers[0].rej(new Error('x'));
    await expect(old).rejects.toThrow('x');
    const again = cache.get('a');
    expect(loader).toHaveBeenCalledTimes(2);
    resolvers[1].res('new');
    expect(await fresh).toBe('new');
    expect(await again).toBe('new');
  });
});

describe('options validation', () => {
  it.each([0, -1, NaN, Infinity, '5' as unknown as number, undefined as unknown as number])(
    'throws RangeError for ttlMs=%s',
    (ttlMs) => {
      expect(() => createCache(async () => 1, { ttlMs })).toThrow(RangeError);
    },
  );
  it('throws RangeError for missing options or non-function now', () => {
    expect(() => createCache(async () => 1, undefined as never)).toThrow(RangeError);
    expect(() => createCache(async () => 1, { ttlMs: 1, now: 5 as never })).toThrow(RangeError);
  });
});

describe('caching and ttl', () => {
  it('returns loaded value and reuses it within ttl', async () => {
    const c = clock();
    const loader = vi.fn(async (k: string) => k + '!');
    const cache = createCache(loader, { ttlMs: 100, now: c.now });
    expect(await cache.get('a')).toBe('a!');
    c.set(99);
    expect(await cache.get('a')).toBe('a!');
    expect(loader).toHaveBeenCalledTimes(1);
  });
  it('reloads after ttl', async () => {
    const c = clock();
    const loader = vi.fn(async () => 1);
    const cache = createCache(loader, { ttlMs: 100, now: c.now });
    await cache.get('a');
    c.set(100);
    await cache.get('a');
    expect(loader).toHaveBeenCalledTimes(2);
  });
});
