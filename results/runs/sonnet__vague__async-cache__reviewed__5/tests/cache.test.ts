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
    const loader = vi.fn(async (k: string) => k + t);
    const c = createCache(loader, { ttlMs: 100, now: () => t });
    expect(await c.get('a')).toBe('a0');
    t = 99;
    expect(await c.get('a')).toBe('a0');
    t = 100;
    expect(await c.get('a')).toBe('a100');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('dedupes concurrent calls', async () => {
    const d = deferred<number>();
    const loader = vi.fn(() => d.promise);
    const c = createCache(loader, { ttlMs: 100 });
    const ps = [c.get('a'), c.get('a'), c.get('a')];
    d.resolve(7);
    expect(await Promise.all(ps)).toEqual([7, 7, 7]);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('propagates errors and does not cache them', async () => {
    const loader = vi
      .fn<(k: string) => Promise<number>>()
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValue(1);
    const c = createCache(loader, { ttlMs: 100 });
    const [r1, r2] = await Promise.allSettled([c.get('a'), c.get('a')]);
    expect(r1.status).toBe('rejected');
    expect(r2.status).toBe('rejected');
    expect(await c.get('a')).toBe(1);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('invalidate drops cached value', async () => {
    let n = 0;
    const c = createCache(async () => ++n, { ttlMs: 1000 });
    expect(await c.get('a')).toBe(1);
    c.invalidate('a');
    expect(await c.get('a')).toBe(2);
  });

  it('invalidate during in-flight load: stale result is not shared or cached', async () => {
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
    d1.resolve('old');
    expect(await old).toBe('old');
    expect(await fresh).toBe('new');
    expect(await c.get('a')).toBe('new');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('stale in-flight result does not populate cache after invalidate', async () => {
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

  it('keys are independent', async () => {
    const loader = vi.fn(async (k: string) => k);
    const c = createCache(loader, { ttlMs: 100 });
    await c.get('a');
    await c.get('b');
    c.invalidate('a');
    await c.get('b');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('throws RangeError on invalid options', () => {
    const l = async () => 1;
    for (const ttlMs of [-1, NaN, Infinity, '5' as any, undefined as any]) {
      expect(() => createCache(l, { ttlMs })).toThrow(RangeError);
    }
    expect(() => createCache(l, { ttlMs: 1, now: 5 as any })).toThrow(RangeError);
  });
});
