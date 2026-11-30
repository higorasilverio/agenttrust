import { describe, it, expect, vi } from 'vitest';
import { createCache } from '../src/index';

function deferred<T>() {
  let resolve!: (v: T) => void, reject!: (e: unknown) => void;
  const promise = new Promise<T>((a, b) => { resolve = a; reject = b; });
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

  it('reloads after ttl elapsed (boundary)', async () => {
    let t = 0;
    let n = 0;
    const c = createCache(async () => ++n, { ttlMs: 100, now: () => t });
    expect(await c.get('a')).toBe(1);
    t = 100;
    expect(await c.get('a')).toBe(2);
  });

  it('ttl counts from when value arrived, not from request start of a slow load', async () => {
    let t = 0;
    const d = deferred<number>();
    const loader = vi.fn(() => d.promise);
    const c = createCache(loader, { ttlMs: 100, now: () => t });
    const p = c.get('a');
    t = 90;
    d.resolve(1);
    await p;
    t = 150; // 60ms after value arrived: still fresh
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

  it('dedupes concurrent gets', async () => {
    const d = deferred<number>();
    const loader = vi.fn(() => d.promise);
    const c = createCache(loader, { ttlMs: 100 });
    const ps = [c.get('a'), c.get('a'), c.get('a')];
    d.resolve(7);
    expect(await Promise.all(ps)).toEqual([7, 7, 7]);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('dedupes concurrent gets even with ttl 0', async () => {
    const d = deferred<number>();
    const loader = vi.fn(() => d.promise);
    const c = createCache(loader, { ttlMs: 0 });
    const ps = [c.get('a'), c.get('a')];
    d.resolve(1);
    await Promise.all(ps);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('propagates errors to all concurrent callers and does not cache failure', async () => {
    const d = deferred<number>();
    const loader = vi.fn<(k: string) => Promise<number>>().mockReturnValueOnce(d.promise).mockResolvedValue(5);
    const c = createCache(loader, { ttlMs: 100 });
    const ps = [c.get('a'), c.get('a')];
    const err = new Error('boom');
    d.reject(err);
    const rs = await Promise.allSettled(ps);
    expect(rs.map((r) => r.status)).toEqual(['rejected', 'rejected']);
    expect((rs[0] as PromiseRejectedResult).reason).toBe(err);
    expect(await c.get('a')).toBe(5);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('synchronous loader throw is returned as rejection and not cached', async () => {
    let n = 0;
    const c = createCache((): Promise<number> => {
      if (n++ === 0) throw new Error('sync');
      return Promise.resolve(1);
    }, { ttlMs: 100 });
    await expect(c.get('a')).rejects.toThrow('sync');
    expect(await c.get('a')).toBe(1);
  });

  it('invalidate forces reload', async () => {
    let n = 0;
    const c = createCache(async () => ++n, { ttlMs: 1000 });
    expect(await c.get('a')).toBe(1);
    c.invalidate('a');
    expect(await c.get('a')).toBe(2);
  });

  it('invalidate does not affect other keys', async () => {
    const loader = vi.fn(async (k: string) => k);
    const c = createCache(loader, { ttlMs: 1000 });
    await c.get('a');
    await c.get('b');
    c.invalidate('a');
    await c.get('b');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('invalidate during an in-flight load: later get never sees pre-change value', async () => {
    const d1 = deferred<string>();
    const d2 = deferred<string>();
    const loader = vi.fn<(k: string) => Promise<string>>().mockReturnValueOnce(d1.promise).mockReturnValueOnce(d2.promise);
    const c = createCache(loader, { ttlMs: 1000 });
    const p1 = c.get('a');
    c.invalidate('a');
    d1.resolve('old');
    await p1;
    const p2 = c.get('a');
    d2.resolve('new');
    expect(await p2).toBe('new');
    expect(await c.get('a')).toBe('new');
  });

  it('get after invalidate while old load is pending does not join the old load', async () => {
    const d1 = deferred<string>();
    const d2 = deferred<string>();
    const loader = vi.fn<(k: string) => Promise<string>>().mockReturnValueOnce(d1.promise).mockReturnValueOnce(d2.promise);
    const c = createCache(loader, { ttlMs: 1000 });
    void c.get('a');
    c.invalidate('a');
    const p2 = c.get('a');
    d2.resolve('new');
    d1.resolve('old');
    expect(await p2).toBe('new');
    expect(await c.get('a')).toBe('new');
  });

  it('old failing load after invalidate does not clear the newer in-flight load', async () => {
    const d1 = deferred<string>();
    const d2 = deferred<string>();
    const loader = vi.fn<(k: string) => Promise<string>>().mockReturnValueOnce(d1.promise).mockReturnValueOnce(d2.promise);
    const c = createCache(loader, { ttlMs: 1000 });
    const p1 = c.get('a').catch(() => 'x');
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

  it('invalidate of unknown key is harmless', () => {
    const c = createCache(async () => 1, { ttlMs: 10 });
    expect(() => c.invalidate('nope')).not.toThrow();
  });

  it('ttlMs 0 never serves from cache', async () => {
    let n = 0;
    const c = createCache(async () => ++n, { ttlMs: 0, now: () => 5 });
    await c.get('a');
    expect(await c.get('a')).toBe(2);
  });

  it.each([-1, NaN, Infinity, -Infinity, '10', undefined, null])('invalid ttlMs %s throws RangeError', (ttl) => {
    expect(() => createCache(async () => 1, { ttlMs: ttl as any })).toThrow(RangeError);
  });

  it('missing options throws RangeError', () => {
    expect(() => createCache(async () => 1, undefined as any)).toThrow(RangeError);
  });

  it('invalid now throws RangeError', () => {
    expect(() => createCache(async () => 1, { ttlMs: 1, now: 5 as any })).toThrow(RangeError);
  });

  it('caches falsy values', async () => {
    const loader = vi.fn(async () => 0);
    const c = createCache(loader, { ttlMs: 100 });
    await c.get('a');
    await c.get('a');
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('uses Date.now by default', async () => {
    vi.useFakeTimers();
    try {
      let n = 0;
      const c = createCache(async () => ++n, { ttlMs: 100 });
      await c.get('a');
      vi.advanceTimersByTime(50);
      expect(await c.get('a')).toBe(1);
      vi.advanceTimersByTime(60);
      expect(await c.get('a')).toBe(2);
    } finally {
      vi.useRealTimers();
    }
  });
});
