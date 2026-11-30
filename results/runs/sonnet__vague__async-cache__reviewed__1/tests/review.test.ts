import { describe, it, expect, vi } from 'vitest';
import { createCache } from '../src/index';

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

describe('createCache', () => {
  it('returns loaded value and caches within ttl', async () => {
    let t = 0;
    const loader = vi.fn(async (k: string) => k + '!');
    const c = createCache(loader, { ttlMs: 100, now: () => t });
    expect(await c.get('a')).toBe('a!');
    t = 99;
    expect(await c.get('a')).toBe('a!');
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('reloads after ttl elapsed', async () => {
    let t = 0;
    const loader = vi.fn(async () => ++t);
    const c = createCache(loader, { ttlMs: 100, now: () => t });
    await c.get('a');
    t = 1000;
    await c.get('a');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('ttl is counted from when the value was loaded', async () => {
    let t = 0;
    const d = deferred<number>();
    const loader = vi.fn(() => d.promise);
    const c = createCache(loader, { ttlMs: 100, now: () => t });
    const p = c.get('a');
    t = 500;
    d.resolve(1);
    await p;
    t = 550;
    await c.get('a');
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('keys are independent', async () => {
    const loader = vi.fn(async (k: string) => k);
    const c = createCache(loader, { ttlMs: 100 });
    expect(await c.get('a')).toBe('a');
    expect(await c.get('b')).toBe('b');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('dedupes concurrent gets for same key', async () => {
    const d = deferred<number>();
    const loader = vi.fn(() => d.promise);
    const c = createCache(loader, { ttlMs: 100 });
    const ps = [c.get('a'), c.get('a'), c.get('a')];
    d.resolve(7);
    expect(await Promise.all(ps)).toEqual([7, 7, 7]);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('dedupes concurrent gets even with ttl 0 (in-flight)', async () => {
    const d = deferred<number>();
    const loader = vi.fn(() => d.promise);
    const c = createCache(loader, { ttlMs: 0 });
    const ps = [c.get('a'), c.get('a')];
    d.resolve(7);
    await Promise.all(ps);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('after expiry concurrent gets trigger only one reload', async () => {
    let t = 0;
    const loader = vi.fn(async () => ++t);
    const c = createCache(loader, { ttlMs: 10, now: () => t });
    await c.get('a');
    t = 1000;
    const r = await Promise.all([c.get('a'), c.get('a'), c.get('a')]);
    expect(new Set(r).size).toBe(1);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('propagates loader errors to all concurrent callers', async () => {
    const d = deferred<number>();
    const loader = vi.fn(() => d.promise);
    const c = createCache(loader, { ttlMs: 100 });
    const results = Promise.allSettled([c.get('a'), c.get('a')]);
    d.reject(new Error('boom'));
    const r = await results;
    expect(r.map((x) => x.status)).toEqual(['rejected', 'rejected']);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('does not cache failures', async () => {
    let n = 0;
    const loader = vi.fn(async () => { if (++n === 1) throw new Error('x'); return n; });
    const c = createCache(loader, { ttlMs: 100 });
    await expect(c.get('a')).rejects.toThrow('x');
    expect(await c.get('a')).toBe(2);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('handles a loader that throws synchronously as a rejection', async () => {
    let n = 0;
    const loader = vi.fn((): Promise<number> => { if (++n === 1) throw new Error('sync'); return Promise.resolve(n); });
    const c = createCache(loader, { ttlMs: 100 });
    await expect(c.get('a')).rejects.toThrow('sync');
    expect(await c.get('a')).toBe(2);
  });

  it('invalidate forces reload of cached value', async () => {
    let n = 0;
    const c = createCache(async () => ++n, { ttlMs: 1000 });
    expect(await c.get('a')).toBe(1);
    c.invalidate('a');
    expect(await c.get('a')).toBe(2);
  });

  it('invalidate only affects the given key', async () => {
    const loader = vi.fn(async (k: string) => k);
    const c = createCache(loader, { ttlMs: 1000 });
    await c.get('a');
    await c.get('b');
    c.invalidate('a');
    await c.get('b');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('invalidate of unknown key is harmless', () => {
    const c = createCache(async () => 1, { ttlMs: 1000 });
    expect(() => c.invalidate('nope')).not.toThrow();
  });

  it('get after invalidate during in-flight load never returns the stale value', async () => {
    const d1 = deferred<string>();
    const d2 = deferred<string>();
    const loader = vi.fn().mockReturnValueOnce(d1.promise).mockReturnValueOnce(d2.promise);
    const c = createCache<string>(loader, { ttlMs: 1000 });
    void c.get('a');
    c.invalidate('a');
    const p2 = c.get('a');
    d2.resolve('new');
    expect(await p2).toBe('new');
    d1.resolve('old');
    await Promise.resolve();
    await Promise.resolve();
    expect(await c.get('a')).toBe('new');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('stale in-flight load finishing after invalidate is not cached', async () => {
    const d1 = deferred<string>();
    const loader = vi.fn().mockReturnValueOnce(d1.promise).mockResolvedValueOnce('new');
    const c = createCache<string>(loader, { ttlMs: 1000 });
    const p1 = c.get('a');
    c.invalidate('a');
    d1.resolve('old');
    await p1;
    expect(await c.get('a')).toBe('new');
  });

  it('stale in-flight failure after invalidate does not remove the newer entry', async () => {
    const d1 = deferred<string>();
    const d2 = deferred<string>();
    const loader = vi.fn().mockReturnValueOnce(d1.promise).mockReturnValueOnce(d2.promise);
    const c = createCache<string>(loader, { ttlMs: 1000 });
    const p1 = c.get('a').catch(() => 'err');
    c.invalidate('a');
    const p2 = c.get('a');
    d1.reject(new Error('x'));
    await p1;
    const p3 = c.get('a');
    d2.resolve('new');
    expect(await p2).toBe('new');
    expect(await p3).toBe('new');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('ttl 0 means never reuse a finished value', async () => {
    let n = 0;
    const c = createCache(async () => ++n, { ttlMs: 0 });
    await c.get('a');
    expect(await c.get('a')).toBe(2);
  });

  it('uses Date.now by default', async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(0);
      let n = 0;
      const c = createCache(async () => ++n, { ttlMs: 100 });
      await c.get('a');
      vi.setSystemTime(50);
      expect(await c.get('a')).toBe(1);
      vi.setSystemTime(200);
      expect(await c.get('a')).toBe(2);
    } finally {
      vi.useRealTimers();
    }
  });

  describe('invalid options throw RangeError', () => {
    const l = async () => 1;
    const bads: unknown[] = [-1, NaN, Infinity, -Infinity, '10', undefined, null];
    for (const bad of bads) {
      it(`ttlMs=${String(bad)}`, () => {
        expect(() => createCache(l, { ttlMs: bad as number })).toThrow(RangeError);
      });
    }
    it('missing options', () => {
      expect(() => createCache(l, undefined as never)).toThrow(RangeError);
    });
    it('now not a function', () => {
      expect(() => createCache(l, { ttlMs: 1, now: 5 as never })).toThrow(RangeError);
    });
    it('loader not a function', () => {
      expect(() => createCache(5 as never, { ttlMs: 1 })).toThrow(RangeError);
    });
  });
});
