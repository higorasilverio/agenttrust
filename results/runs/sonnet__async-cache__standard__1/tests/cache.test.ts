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

describe('cache', () => {
  it('caches within ttl and reloads after', async () => {
    let t = 0;
    let n = 0;
    const loader = vi.fn(async (k: string) => k + ++n);
    const c = createCache(loader, { ttlMs: 10, now: () => t });
    expect(await c.get('a')).toBe('a1');
    t = 9;
    expect(await c.get('a')).toBe('a1');
    t = 10;
    expect(await c.get('a')).toBe('a2');
  });

  it('shares in-flight loads and errors, does not cache failure', async () => {
    const d = deferred<number>();
    const loader = vi.fn<(k: string) => Promise<number>>().mockReturnValueOnce(d.promise);
    const c = createCache(loader, { ttlMs: 10 });
    const p1 = c.get('a');
    const p2 = c.get('a');
    const err = new Error('x');
    d.reject(err);
    await expect(p1).rejects.toBe(err);
    await expect(p2).rejects.toBe(err);
    expect(loader).toHaveBeenCalledTimes(1);
    loader.mockResolvedValueOnce(5);
    expect(await c.get('a')).toBe(5);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('does not return stale value when reload fails', async () => {
    let t = 0;
    const loader = vi
      .fn<(k: string) => Promise<number>>()
      .mockResolvedValueOnce(1)
      .mockRejectedValueOnce(new Error('f'));
    const c = createCache(loader, { ttlMs: 5, now: () => t });
    await c.get('a');
    t = 5;
    await expect(c.get('a')).rejects.toThrow('f');
  });

  it('invalidate forces reload; unknown key is a no-op', async () => {
    const loader = vi.fn(async () => Math.random());
    const c = createCache(loader, { ttlMs: 1000 });
    c.invalidate('zz');
    await c.get('a');
    c.invalidate('a');
    await c.get('a');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('invalidate during load: old result never stored', async () => {
    const d1 = deferred<string>();
    const d2 = deferred<string>();
    const loader = vi
      .fn<(k: string) => Promise<string>>()
      .mockReturnValueOnce(d1.promise)
      .mockReturnValueOnce(d2.promise);
    const c = createCache(loader, { ttlMs: 1000 });
    const old = c.get('a');
    c.invalidate('a');
    const fresh = c.get('a');
    expect(loader).toHaveBeenCalledTimes(2);
    d2.resolve('new');
    expect(await fresh).toBe('new');
    d1.resolve('old');
    expect(await old).toBe('old');
    expect(await c.get('a')).toBe('new');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('old load finishing alone does not populate cache', async () => {
    const d1 = deferred<string>();
    const loader = vi
      .fn<(k: string) => Promise<string>>()
      .mockReturnValueOnce(d1.promise)
      .mockResolvedValueOnce('new');
    const c = createCache(loader, { ttlMs: 1000 });
    const old = c.get('a');
    c.invalidate('a');
    d1.resolve('old');
    await old;
    expect(await c.get('a')).toBe('new');
  });

  it('keys are independent; caches have own state', async () => {
    const d = deferred<string>();
    const loader = vi.fn((k: string) => (k === 'slow' ? d.promise : Promise.resolve(k)));
    const c = createCache(loader, { ttlMs: 1000 });
    const slow = c.get('slow');
    expect(await c.get('b')).toBe('b');
    c.invalidate('b');
    d.resolve('s');
    expect(await slow).toBe('s');
    const c2 = createCache(loader, { ttlMs: 1000 });
    await c2.get('slow');
    expect(loader).toHaveBeenCalledTimes(3);
  });

  it('validates ttlMs', () => {
    for (const ttlMs of [0, -1, NaN, Infinity, '5' as unknown as number]) {
      expect(() => createCache(async () => 1, { ttlMs })).toThrow(RangeError);
    }
  });
});
