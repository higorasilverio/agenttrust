import { describe, it, expect, vi } from 'vitest';
import { createCache } from '../src/index';

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((a, b) => { resolve = a; reject = b; });
  return { promise, resolve, reject };
}

describe('ttl', () => {
  it('serves cached value within ttl', async () => {
    let t = 0;
    const loader = vi.fn(async (k: string) => k + Math.random());
    const c = createCache(loader, { ttlMs: 100, now: () => t });
    const a = await c.get('a');
    t = 99;
    expect(await c.get('a')).toBe(a);
    expect(loader).toHaveBeenCalledTimes(1);
  });
  it('reloads after ttl elapsed', async () => {
    let t = 0;
    let n = 0;
    const loader = vi.fn(async () => ++n);
    const c = createCache(loader, { ttlMs: 100, now: () => t });
    expect(await c.get('a')).toBe(1);
    t = 100;
    expect(await c.get('a')).toBe(2);
    t = 1000;
    expect(await c.get('a')).toBe(3);
  });
  it('keys are cached independently', async () => {
    const loader = vi.fn(async (k: string) => k);
    const c = createCache(loader, { ttlMs: 100, now: () => 0 });
    expect(await c.get('a')).toBe('a');
    expect(await c.get('b')).toBe('b');
    expect(loader).toHaveBeenCalledTimes(2);
  });
  it('ttl counts from when the value was read (loader start), not when a slow loader finished', async () => {
    let t = 0;
    const d = deferred<number>();
    let n = 0;
    const loader = vi.fn((): Promise<number> => (++n === 1 ? d.promise : Promise.resolve(n)));
    const c = createCache(loader, { ttlMs: 100, now: () => t });
    const p = c.get('a');
    t = 90;
    d.resolve(1);
    await p;
    t = 150; // value was read at t=0, so it is 150ms old
    expect(await c.get('a')).toBe(2);
  });
  it('uses Date.now by default', async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(0);
      const loader = vi.fn(async () => 1);
      const c = createCache(loader, { ttlMs: 100 });
      await c.get('a');
      vi.setSystemTime(50);
      await c.get('a');
      expect(loader).toHaveBeenCalledTimes(1);
      vi.setSystemTime(200);
      await c.get('a');
      expect(loader).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });
  it('ttlMs 0 is valid and never serves stale values', async () => {
    const loader = vi.fn(async () => 1);
    const c = createCache(loader, { ttlMs: 0, now: () => 5 });
    await c.get('a');
    await c.get('a');
    expect(loader).toHaveBeenCalledTimes(2);
  });
});

describe('concurrency', () => {
  it('calls loader once for simultaneous gets of same key', async () => {
    const d = deferred<string>();
    const loader = vi.fn(() => d.promise);
    const c = createCache(loader, { ttlMs: 100 });
    const ps = [c.get('a'), c.get('a'), c.get('a')];
    d.resolve('x');
    expect(await Promise.all(ps)).toEqual(['x', 'x', 'x']);
    expect(loader).toHaveBeenCalledTimes(1);
  });
  it('different keys load separately', async () => {
    const loader = vi.fn(async (k: string) => k);
    const c = createCache(loader, { ttlMs: 100 });
    expect(await Promise.all([c.get('a'), c.get('b')])).toEqual(['a', 'b']);
    expect(loader).toHaveBeenCalledTimes(2);
  });
  it('concurrent callers with ttl 0 still share one in-flight load', async () => {
    const d = deferred<string>();
    const loader = vi.fn(() => d.promise);
    const c = createCache(loader, { ttlMs: 0 });
    const ps = [c.get('a'), c.get('a')];
    d.resolve('x');
    await Promise.all(ps);
    expect(loader).toHaveBeenCalledTimes(1);
  });
});

describe('errors', () => {
  it('propagates loader rejection to all concurrent callers, loader called once', async () => {
    const d = deferred<string>();
    const loader = vi.fn(() => d.promise);
    const c = createCache(loader, { ttlMs: 100 });
    const ps = [c.get('a'), c.get('a')];
    const err = new Error('boom');
    d.reject(err);
    await expect(ps[0]).rejects.toBe(err);
    await expect(ps[1]).rejects.toBe(err);
    expect(loader).toHaveBeenCalledTimes(1);
  });
  it('does not cache failure: next get retries', async () => {
    let n = 0;
    const loader = vi.fn(async () => {
      if (++n === 1) throw new Error('x');
      return 'ok';
    });
    const c = createCache(loader, { ttlMs: 100 });
    await expect(c.get('a')).rejects.toThrow('x');
    expect(await c.get('a')).toBe('ok');
  });
  it('synchronous loader throw becomes a rejection and is not cached', async () => {
    let n = 0;
    const loader = vi.fn((): Promise<string> => {
      if (++n === 1) throw new Error('sync');
      return Promise.resolve('ok');
    });
    const c = createCache(loader, { ttlMs: 100 });
    await expect(c.get('a')).rejects.toThrow('sync');
    expect(await c.get('a')).toBe('ok');
  });
  it('an old failing load does not evict a newer successful entry', async () => {
    const d1 = deferred<string>();
    let n = 0;
    const loader = vi.fn((): Promise<string> => (++n === 1 ? d1.promise : Promise.resolve('new')));
    const c = createCache(loader, { ttlMs: 100 });
    const p1 = c.get('a');
    c.invalidate('a');
    expect(await c.get('a')).toBe('new');
    d1.reject(new Error('old'));
    await expect(p1).rejects.toThrow('old');
    expect(await c.get('a')).toBe('new');
    expect(loader).toHaveBeenCalledTimes(2);
  });
});

describe('invalidate', () => {
  it('forces reload of a cached key', async () => {
    let n = 0;
    const c = createCache(async () => ++n, { ttlMs: 1000, now: () => 0 });
    expect(await c.get('a')).toBe(1);
    c.invalidate('a');
    expect(await c.get('a')).toBe(2);
  });
  it('only affects the given key', async () => {
    const loader = vi.fn(async (k: string) => k);
    const c = createCache(loader, { ttlMs: 1000, now: () => 0 });
    await c.get('a');
    await c.get('b');
    c.invalidate('a');
    await c.get('b');
    expect(loader).toHaveBeenCalledTimes(2);
  });
  it('invalidating an unknown key does not throw', () => {
    const c = createCache(async () => 1, { ttlMs: 1 });
    expect(() => c.invalidate('nope')).not.toThrow();
  });
  it('get after invalidate during an in-flight load does not join the old (pre-change) load', async () => {
    const d1 = deferred<string>();
    let n = 0;
    const loader = vi.fn((): Promise<string> => (++n === 1 ? d1.promise : Promise.resolve('fresh')));
    const c = createCache(loader, { ttlMs: 1000 });
    const p1 = c.get('a');
    c.invalidate('a');
    expect(await c.get('a')).toBe('fresh');
    d1.resolve('stale');
    await p1;
    expect(await c.get('a')).toBe('fresh');
  });
  it('stale in-flight load finishing after invalidate is not cached', async () => {
    const d1 = deferred<string>();
    let n = 0;
    const loader = vi.fn((): Promise<string> => (++n === 1 ? d1.promise : Promise.resolve('fresh')));
    const c = createCache(loader, { ttlMs: 1000 });
    const p1 = c.get('a');
    c.invalidate('a');
    d1.resolve('stale');
    await p1;
    expect(await c.get('a')).toBe('fresh');
  });
  it('a stale load resolving while a newer load is in flight does not poison the cache', async () => {
    const d1 = deferred<string>();
    const d2 = deferred<string>();
    let n = 0;
    const loader = vi.fn((): Promise<string> => (++n === 1 ? d1.promise : d2.promise));
    const c = createCache(loader, { ttlMs: 1000 });
    void c.get('a');
    c.invalidate('a');
    const p2 = c.get('a');
    d1.resolve('stale');
    await Promise.resolve();
    const p3 = c.get('a');
    d2.resolve('fresh');
    expect(await p2).toBe('fresh');
    expect(await p3).toBe('fresh');
    expect(loader).toHaveBeenCalledTimes(2);
  });
});

describe('options validation', () => {
  const ok = async () => 1;
  it.each([-1, NaN, Infinity, -Infinity])('rejects ttlMs %s with RangeError', (ttl) => {
    expect(() => createCache(ok, { ttlMs: ttl })).toThrow(RangeError);
  });
  it('rejects non-number ttlMs', () => {
    expect(() => createCache(ok, { ttlMs: '5' as any })).toThrow(RangeError);
    expect(() => createCache(ok, { ttlMs: undefined as any })).toThrow(RangeError);
  });
  it('rejects missing options', () => {
    expect(() => createCache(ok, undefined as any)).toThrow(RangeError);
  });
  it('rejects non-function now', () => {
    expect(() => createCache(ok, { ttlMs: 1, now: 5 as any })).toThrow(RangeError);
  });
  it('accepts valid options', () => {
    expect(() => createCache(ok, { ttlMs: 0 })).not.toThrow();
    expect(() => createCache(ok, { ttlMs: 10, now: () => 0 })).not.toThrow();
  });
});
