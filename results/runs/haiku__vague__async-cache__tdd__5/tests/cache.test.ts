import { describe, it, expect, vi } from 'vitest';
import { createCache } from '../src/index';

function fakeClock(start = 0) {
  let t = start;
  return {
    now: () => t,
    advance: (ms: number) => {
      t += ms;
    },
  };
}

describe('option validation', () => {
  const loader = async () => 'v';

  it.each([
    ['negative', -1],
    ['NaN', Number.NaN],
    ['Infinity', Number.POSITIVE_INFINITY],
  ])('throws RangeError for ttlMs that is %s', (_label, ttlMs) => {
    expect(() => createCache(loader, { ttlMs })).toThrow(RangeError);
  });

  it('accepts ttlMs of 0', () => {
    expect(() => createCache(loader, { ttlMs: 0 })).not.toThrow();
  });
});

describe('invalidate', () => {
  it('makes the next get load a fresh value even before ttlMs passes', async () => {
    const clock = fakeClock();
    let n = 0;
    const loader = vi.fn(async () => ++n);
    const cache = createCache(loader, { ttlMs: 1000, now: clock.now });

    expect(await cache.get('a')).toBe(1);
    cache.invalidate('a');
    expect(await cache.get('a')).toBe(2);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('does not affect other keys', async () => {
    const clock = fakeClock();
    const loader = vi.fn(async (key: string) => `v:${key}`);
    const cache = createCache(loader, { ttlMs: 1000, now: clock.now });

    await cache.get('a');
    await cache.get('b');
    cache.invalidate('a');
    await cache.get('b'); // still cached
    expect(loader).toHaveBeenCalledTimes(2);
    await cache.get('a'); // reloaded
    expect(loader).toHaveBeenCalledTimes(3);
  });

  it('a get after invalidate never gets a value read before the change, even if that read is still in flight', async () => {
    const clock = fakeClock();
    const resolvers: Array<(v: string) => void> = [];
    const loader = vi.fn(
      () => new Promise<string>((r) => {
        resolvers.push(r);
      }),
    );
    const cache = createCache(loader, { ttlMs: 1000, now: clock.now });

    const old = cache.get('a'); // read started before the price change
    cache.invalidate('a');
    const fresh = cache.get('a'); // must not join the old read

    expect(loader).toHaveBeenCalledTimes(2);
    resolvers[1]('new price');
    expect(await fresh).toBe('new price');

    resolvers[0]('old price');
    await old;
    // the old read finished late; it must not overwrite the fresh value
    expect(await cache.get('a')).toBe('new price');
    expect(loader).toHaveBeenCalledTimes(2);
  });
});

describe('loader failures', () => {
  it('gives the error to every concurrent caller', async () => {
    const clock = fakeClock();
    const boom = new Error('pricing down');
    const loader = vi.fn(async () => {
      throw boom;
    });
    const cache = createCache(loader, { ttlMs: 1000, now: clock.now });

    const results = await Promise.allSettled([cache.get('a'), cache.get('a')]);
    expect(results).toEqual([
      { status: 'rejected', reason: boom },
      { status: 'rejected', reason: boom },
    ]);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('does not keep the failure: the next get calls the loader again', async () => {
    const clock = fakeClock();
    let calls = 0;
    const loader = vi.fn(async () => {
      calls++;
      if (calls === 1) throw new Error('first try fails');
      return 'ok';
    });
    const cache = createCache(loader, { ttlMs: 1000, now: clock.now });

    await expect(cache.get('a')).rejects.toThrow('first try fails');
    expect(await cache.get('a')).toBe('ok');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('does not treat a synchronously throwing loader differently', async () => {
    const clock = fakeClock();
    const loader = vi.fn((): Promise<string> => {
      throw new Error('sync boom');
    });
    const cache = createCache(loader, { ttlMs: 1000, now: clock.now });

    await expect(cache.get('a')).rejects.toThrow('sync boom');
    await expect(cache.get('a')).rejects.toThrow('sync boom');
    expect(loader).toHaveBeenCalledTimes(2);
  });
});

describe('concurrent loads', () => {
  it('calls the loader only once for simultaneous gets of the same key', async () => {
    const clock = fakeClock();
    let resolve!: (v: string) => void;
    const loader = vi.fn(
      () => new Promise<string>((r) => {
        resolve = r;
      }),
    );
    const cache = createCache(loader, { ttlMs: 1000, now: clock.now });

    const p1 = cache.get('a');
    const p2 = cache.get('a');
    const p3 = cache.get('a');
    resolve('v');

    expect(await Promise.all([p1, p2, p3])).toEqual(['v', 'v', 'v']);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('loads different keys independently', async () => {
    const clock = fakeClock();
    const loader = vi.fn(async (key: string) => `v:${key}`);
    const cache = createCache(loader, { ttlMs: 1000, now: clock.now });

    const [a, b] = await Promise.all([cache.get('a'), cache.get('b')]);
    expect([a, b]).toEqual(['v:a', 'v:b']);
    expect(loader).toHaveBeenCalledTimes(2);
  });
});

describe('get with ttl', () => {
  it('returns the loaded value and does not reload within ttlMs', async () => {
    const clock = fakeClock();
    const loader = vi.fn(async (key: string) => `price:${key}`);
    const cache = createCache(loader, { ttlMs: 1000, now: clock.now });

    expect(await cache.get('a')).toBe('price:a');
    clock.advance(999);
    expect(await cache.get('a')).toBe('price:a');
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('reloads the value once ttlMs has passed', async () => {
    const clock = fakeClock();
    let n = 0;
    const loader = vi.fn(async () => ++n);
    const cache = createCache(loader, { ttlMs: 1000, now: clock.now });

    expect(await cache.get('a')).toBe(1);
    clock.advance(1000);
    expect(await cache.get('a')).toBe(2);
    expect(loader).toHaveBeenCalledTimes(2);
  });
});
