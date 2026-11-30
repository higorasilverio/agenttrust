import { describe, it, expect, vi } from 'vitest';
import { createCache } from '../src/index';

describe('createCache: TTL', () => {
  it('returns the loaded value and reuses it within ttlMs', async () => {
    let t = 0;
    const loader = vi.fn(async (key: string) => `price:${key}:${loader.mock.calls.length}`);
    const cache = createCache(loader, { ttlMs: 1000, now: () => t });

    const first = await cache.get('apple');
    t = 999;
    const second = await cache.get('apple');

    expect(second).toBe(first);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('loads again once ttlMs has passed', async () => {
    let t = 0;
    const loader = vi.fn(async (key: string) => `v${loader.mock.calls.length}`);
    const cache = createCache(loader, { ttlMs: 1000, now: () => t });

    const first = await cache.get('apple');
    t = 1000;
    const second = await cache.get('apple');

    expect(first).toBe('v1');
    expect(second).toBe('v2');
    expect(loader).toHaveBeenCalledTimes(2);
  });
});

describe('createCache: loader failures', () => {
  it('passes the loader error to the caller', async () => {
    const boom = new Error('pricing down');
    const cache = createCache(async () => { throw boom; }, { ttlMs: 1000, now: () => 0 });

    await expect(cache.get('apple')).rejects.toBe(boom);
  });

  it('does not keep a failure: the next get calls the loader again', async () => {
    let fail = true;
    const loader = vi.fn(async (key: string) => {
      if (fail) throw new Error('pricing down');
      return `p-${key}`;
    });
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

    await expect(cache.get('apple')).rejects.toThrow('pricing down');
    fail = false;
    await expect(cache.get('apple')).resolves.toBe('p-apple');
    expect(loader).toHaveBeenCalledTimes(2);
  });
});

describe('createCache: invalidate', () => {
  it('loads again after invalidate, even within ttlMs', async () => {
    let price = 10;
    const loader = vi.fn(async () => price);
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

    await expect(cache.get('apple')).resolves.toBe(10);
    price = 12;
    cache.invalidate('apple');
    await expect(cache.get('apple')).resolves.toBe(12);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('does not let a load that started before invalidate fill the cache', async () => {
    const resolvers: Array<(v: string) => void> = [];
    const loader = vi.fn(
      () => new Promise<string>((resolve) => { resolvers.push(resolve); }),
    );
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

    const oldRead = cache.get('apple');
    cache.invalidate('apple');
    const newRead = cache.get('apple');
    expect(loader).toHaveBeenCalledTimes(2);

    resolvers[1]('new');
    resolvers[0]('old');
    await expect(newRead).resolves.toBe('new');
    await oldRead;

    await expect(cache.get('apple')).resolves.toBe('new');
    expect(loader).toHaveBeenCalledTimes(2);
  });
});

describe('createCache: options validation', () => {
  const loader = async () => 'x';

  it.each([NaN, -1, -0.5])('throws RangeError for ttlMs=%s', (ttlMs) => {
    expect(() => createCache(loader, { ttlMs })).toThrow(RangeError);
  });

  it('accepts ttlMs of 0 and Infinity', () => {
    expect(() => createCache(loader, { ttlMs: 0 })).not.toThrow();
    expect(() => createCache(loader, { ttlMs: Infinity })).not.toThrow();
  });
});

describe('createCache: concurrent loads', () => {
  it('calls the loader only once for simultaneous gets of the same key', async () => {
    let resolveLoad!: (v: string) => void;
    const loader = vi.fn(
      () => new Promise<string>((resolve) => { resolveLoad = resolve; }),
    );
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

    const a = cache.get('apple');
    const b = cache.get('apple');
    const c = cache.get('apple');
    resolveLoad('42');

    await expect(Promise.all([a, b, c])).resolves.toEqual(['42', '42', '42']);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('loads different keys independently', async () => {
    const loader = vi.fn(async (key: string) => `p-${key}`);
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

    await expect(Promise.all([cache.get('a'), cache.get('b')])).resolves.toEqual(['p-a', 'p-b']);
    expect(loader).toHaveBeenCalledTimes(2);
  });
});
