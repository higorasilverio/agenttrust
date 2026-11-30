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

  it('does not return expired value when reload fails', async () => {
    let t = 0;
    let fail = false;
    const c = createCache(
      async () => {
        if (fail) throw new Error('x');
        return 1;
      },
      { ttlMs: 10, now: () => t },
    );
    await c.get('a');
    t = 10;
    fail = true;
    await expect(c.get('a')).rejects.toThrow('x');
  });

  it('shares in-flight loads and errors, does not cache failures', async () => {
    const d = deferred<number>();
    const loader = vi.fn((_k: string) => d.promise);
    const c = createCache(loader, { ttlMs: 100 });
    const p1 = c.get('a');
    const p2 = c.get('a');
    const err = new Error('boom');
    d.reject(err);
    await expect(p1).rejects.toBe(err);
    await expect(p2).rejects.toBe(err);
    expect(loader).toHaveBeenCalledTimes(1);
    loader.mockResolvedValueOnce(5);
    expect(await c.get('a')).toBe(5);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('handles synchronous loader throw', async () => {
    const c = createCache(
      (): Promise<number> => {
        throw new Error('sync');
      },
      { ttlMs: 1 },
    );
    await expect(c.get('a')).rejects.toThrow('sync');
  });

  it('invalidate forces reload; unknown key is a no-op', async () => {
    let n = 0;
    const c = createCache(async () => ++n, { ttlMs: 100 });
    c.invalidate('zzz');
    await c.get('a');
    c.invalidate('a');
    expect(await c.get('a')).toBe(2);
  });

  it('invalidate during load: old result never stored (old finishes last)', async () => {
    const ds = [deferred<string>(), deferred<string>()];
    let i = 0;
    const loader = vi.fn((_k: string) => ds[i++].promise);
    const c = createCache(loader, { ttlMs: 100 });
    const old = c.get('a');
    c.invalidate('a');
    const fresh = c.get('a');
    expect(loader).toHaveBeenCalledTimes(2);
    ds[1].resolve('new');
    expect(await fresh).toBe('new');
    ds[0].resolve('old');
    expect(await old).toBe('old');
    expect(await c.get('a')).toBe('new');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('invalidate during load: old result not stored when no new load', async () => {
    const d = deferred<string>();
    const loader = vi
      .fn<(k: string) => Promise<string>>()
      .mockReturnValueOnce(d.promise)
      .mockResolvedValueOnce('new');
    const c = createCache<string>(loader, { ttlMs: 100 });
    const old = c.get('a');
    c.invalidate('a');
    d.resolve('old');
    await old;
    expect(await c.get('a')).toBe('new');
  });

  it('old failure does not disturb new load', async () => {
    const ds = [deferred<string>(), deferred<string>()];
    let i = 0;
    const c = createCache((_k: string) => ds[i++].promise, { ttlMs: 100 });
    const old = c.get('a');
    c.invalidate('a');
    const fresh = c.get('a');
    ds[0].reject(new Error('old'));
    await expect(old).rejects.toThrow('old');
    expect(c.get('a')).toBe(fresh);
    ds[1].resolve('new');
    expect(await fresh).toBe('new');
  });

  it('keys are independent', async () => {
    const d = deferred<string>();
    const c = createCache((k: string) => (k === 'slow' ? d.promise : Promise.resolve(k)), {
      ttlMs: 100,
    });
    const slow = c.get('slow');
    expect(await c.get('b')).toBe('b');
    c.invalidate('b');
    d.resolve('s');
    expect(await slow).toBe('s');
  });

  it('caches have separate state', async () => {
    const l = vi.fn(async (k: string) => k);
    const a = createCache(l, { ttlMs: 100 });
    const b = createCache(l, { ttlMs: 100 });
    await a.get('x');
    await b.get('x');
    expect(l).toHaveBeenCalledTimes(2);
  });

  it('validates ttlMs', () => {
    for (const ttlMs of [0, -1, NaN, Infinity, '5' as any]) {
      expect(() => createCache(async () => 1, { ttlMs })).toThrow(RangeError);
    }
  });
});
