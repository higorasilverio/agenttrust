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
    const c = createCache(async () => ++n, { ttlMs: 100, now: () => t });
    expect(await c.get('a')).toBe(1);
    t = 99;
    expect(await c.get('a')).toBe(1);
    t = 100;
    expect(await c.get('a')).toBe(2);
  });

  it('shares in-flight loads and errors, does not cache failure', async () => {
    const d = deferred<number>();
    const loader = vi.fn().mockReturnValueOnce(d.promise).mockResolvedValueOnce(7);
    const c = createCache<number>(loader, { ttlMs: 100 });
    const p1 = c.get('a');
    const p2 = c.get('a');
    const e = new Error('x');
    d.reject(e);
    await expect(p1).rejects.toBe(e);
    await expect(p2).rejects.toBe(e);
    expect(loader).toHaveBeenCalledTimes(1);
    expect(await c.get('a')).toBe(7);
  });

  it('never returns expired value when reload fails', async () => {
    let t = 0;
    let fail = false;
    const c = createCache(
      async () => {
        if (fail) throw new Error('boom');
        return 1;
      },
      { ttlMs: 10, now: () => t },
    );
    await c.get('a');
    t = 10;
    fail = true;
    await expect(c.get('a')).rejects.toThrow('boom');
  });

  it('invalidate removes value; unknown key is a no-op', async () => {
    let n = 0;
    const c = createCache(async () => ++n, { ttlMs: 1000 });
    c.invalidate('zzz');
    await c.get('a');
    c.invalidate('a');
    expect(await c.get('a')).toBe(2);
  });

  it('invalidate during load: old result not stored, even if it finishes last', async () => {
    const d1 = deferred<string>();
    const d2 = deferred<string>();
    const loader = vi.fn().mockReturnValueOnce(d1.promise).mockReturnValueOnce(d2.promise);
    const c = createCache<string>(loader, { ttlMs: 1000 });
    const old = c.get('a');
    c.invalidate('a');
    const fresh = c.get('a');
    d2.resolve('new');
    expect(await fresh).toBe('new');
    d1.resolve('old');
    expect(await old).toBe('old');
    expect(await c.get('a')).toBe('new');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('old load finishing alone after invalidate is not stored', async () => {
    const d1 = deferred<string>();
    const loader = vi.fn().mockReturnValueOnce(d1.promise).mockResolvedValueOnce('new');
    const c = createCache<string>(loader, { ttlMs: 1000 });
    const old = c.get('a');
    c.invalidate('a');
    d1.resolve('old');
    await old;
    expect(await c.get('a')).toBe('new');
  });

  it('old failed load does not disturb the new load', async () => {
    const d1 = deferred<string>();
    const d2 = deferred<string>();
    const loader = vi.fn().mockReturnValueOnce(d1.promise).mockReturnValueOnce(d2.promise);
    const c = createCache<string>(loader, { ttlMs: 1000 });
    const old = c.get('a');
    c.invalidate('a');
    const fresh = c.get('a');
    d1.reject(new Error('old'));
    await expect(old).rejects.toThrow('old');
    expect(c.get('a')).toBe(fresh);
    d2.resolve('new');
    expect(await fresh).toBe('new');
  });

  it('keys are independent', async () => {
    const d = deferred<string>();
    const c = createCache<string>((k) => (k === 'slow' ? d.promise : Promise.resolve(k)), {
      ttlMs: 1000,
    });
    const slow = c.get('slow');
    expect(await c.get('b')).toBe('b');
    c.invalidate('b');
    d.resolve('s');
    expect(await slow).toBe('s');
    expect(await c.get('slow')).toBe('s');
  });

  it('validates ttlMs', () => {
    for (const ttlMs of [0, -1, NaN, Infinity, '5' as any, undefined as any]) {
      expect(() => createCache(async () => 1, { ttlMs })).toThrow(RangeError);
    }
  });

  it('caches have separate state', async () => {
    const loader = vi.fn(async () => 1);
    const a = createCache(loader, { ttlMs: 100 });
    const b = createCache(loader, { ttlMs: 100 });
    await a.get('k');
    await b.get('k');
    expect(loader).toHaveBeenCalledTimes(2);
  });
});
