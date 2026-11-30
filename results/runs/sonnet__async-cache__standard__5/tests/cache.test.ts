import { describe, it, expect, vi } from 'vitest';
import { createCache } from '../src/index';

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((a, b) => {
    resolve = a;
    reject = b;
  });
  return { promise, resolve, reject };
}

describe('createCache', () => {
  it('caches within ttl and reloads after', async () => {
    let t = 0;
    let n = 0;
    const loader = vi.fn(async (k: string) => `${k}${++n}`);
    const c = createCache(loader, { ttlMs: 100, now: () => t });
    expect(await c.get('a')).toBe('a1');
    t = 99;
    expect(await c.get('a')).toBe('a1');
    t = 100;
    expect(await c.get('a')).toBe('a2');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('ttl counts from load finish', async () => {
    let t = 0;
    const d = deferred<string>();
    const c = createCache(() => d.promise, { ttlMs: 10, now: () => t });
    const p = c.get('a');
    t = 50;
    d.resolve('x');
    await p;
    t = 59;
    expect(await c.get('a')).toBe('x');
  });

  it('does not return expired value when reload fails', async () => {
    let t = 0;
    let fail = false;
    const c = createCache(
      async () => {
        if (fail) throw new Error('boom');
        return 'v';
      },
      { ttlMs: 10, now: () => t },
    );
    await c.get('a');
    t = 20;
    fail = true;
    await expect(c.get('a')).rejects.toThrow('boom');
  });

  it('shares in-flight loads and errors, and does not cache failures', async () => {
    const d = deferred<string>();
    const loader = vi.fn(() => d.promise);
    const c = createCache(loader, { ttlMs: 100 });
    const p1 = c.get('a');
    const p2 = c.get('a');
    const err = new Error('fail');
    d.reject(err);
    await expect(p1).rejects.toBe(err);
    await expect(p2).rejects.toBe(err);
    expect(loader).toHaveBeenCalledTimes(1);
    loader.mockImplementation(async () => 'ok');
    expect(await c.get('a')).toBe('ok');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('handles synchronous loader throws', async () => {
    const c = createCache(
      (() => {
        throw new Error('sync');
      }) as any,
      { ttlMs: 10 },
    );
    await expect(c.get('a')).rejects.toThrow('sync');
  });

  it('invalidate forces reload; unknown key is a no-op', async () => {
    const loader = vi.fn(async () => Math.random());
    const c = createCache(loader, { ttlMs: 1000 });
    c.invalidate('nope');
    await c.get('a');
    c.invalidate('a');
    await c.get('a');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('invalidate during load: old result not stored, even if it finishes last', async () => {
    const d1 = deferred<string>();
    const d2 = deferred<string>();
    const loader = vi.fn().mockReturnValueOnce(d1.promise).mockReturnValueOnce(d2.promise);
    const c = createCache<string>(loader, { ttlMs: 1000 });
    const p1 = c.get('a');
    c.invalidate('a');
    const p2 = c.get('a');
    expect(loader).toHaveBeenCalledTimes(2);
    d2.resolve('new');
    expect(await p2).toBe('new');
    d1.resolve('old');
    expect(await p1).toBe('old');
    expect(await c.get('a')).toBe('new');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('old load finishing alone after invalidate is not stored', async () => {
    const d1 = deferred<string>();
    const loader = vi.fn().mockReturnValueOnce(d1.promise).mockResolvedValueOnce('new');
    const c = createCache<string>(loader, { ttlMs: 1000 });
    const p1 = c.get('a');
    c.invalidate('a');
    d1.resolve('old');
    await p1;
    expect(await c.get('a')).toBe('new');
  });

  it('old failing load does not disturb new load', async () => {
    const d1 = deferred<string>();
    const d2 = deferred<string>();
    const loader = vi.fn().mockReturnValueOnce(d1.promise).mockReturnValueOnce(d2.promise);
    const c = createCache<string>(loader, { ttlMs: 1000 });
    const p1 = c.get('a');
    c.invalidate('a');
    const p2 = c.get('a');
    d1.reject(new Error('old'));
    await expect(p1).rejects.toThrow('old');
    const p3 = c.get('a');
    d2.resolve('new');
    expect(await p3).toBe('new');
    expect(await p2).toBe('new');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('keys are independent', async () => {
    const slow = deferred<string>();
    const c = createCache<string>((k) => (k === 'slow' ? slow.promise : Promise.resolve(k)), {
      ttlMs: 1000,
    });
    const ps = c.get('slow');
    expect(await c.get('fast')).toBe('fast');
    c.invalidate('fast');
    slow.resolve('s');
    expect(await ps).toBe('s');

    const loader = vi.fn(async (k: string) => k);
    const c2 = createCache(loader, { ttlMs: 1000 });
    await c2.get('a');
    await c2.get('b');
    c2.invalidate('a');
    await c2.get('b');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('validates ttlMs', () => {
    const l = async () => 1;
    for (const ttlMs of [0, -1, NaN, Infinity, '5' as any, undefined as any]) {
      expect(() => createCache(l, { ttlMs })).toThrow(RangeError);
    }
  });

  it('caches have separate state', async () => {
    const loader = vi.fn(async () => 1);
    const a = createCache(loader, { ttlMs: 1000 });
    const b = createCache(loader, { ttlMs: 1000 });
    await a.get('k');
    await b.get('k');
    expect(loader).toHaveBeenCalledTimes(2);
  });
});
