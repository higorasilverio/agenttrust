import { describe, it, expect, vi } from 'vitest';
import { createCache } from '../src/index';

const deferred = <T>() => {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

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

  it('dedupes concurrent calls', async () => {
    const loader = vi.fn(async () => 'x');
    const c = createCache(loader, { ttlMs: 100 });
    expect(await Promise.all([c.get('a'), c.get('a'), c.get('a')])).toEqual(['x', 'x', 'x']);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('separates keys', async () => {
    const loader = vi.fn(async (k: string) => k);
    const c = createCache(loader, { ttlMs: 100 });
    await c.get('a');
    await c.get('b');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('does not cache failures', async () => {
    let n = 0;
    const c = createCache(
      async () => {
        if (++n === 1) throw new Error('boom');
        return n;
      },
      { ttlMs: 100 },
    );
    await expect(c.get('a')).rejects.toThrow('boom');
    expect(await c.get('a')).toBe(2);
  });

  it('propagates error to all concurrent callers', async () => {
    const d = deferred<number>();
    const loader = vi.fn(() => d.promise);
    const c = createCache(loader, { ttlMs: 100 });
    const ps = [c.get('a'), c.get('a')];
    d.reject(new Error('boom'));
    for (const p of ps) await expect(p).rejects.toThrow('boom');
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('invalidate drops cached value', async () => {
    let n = 0;
    const c = createCache(async () => ++n, { ttlMs: 1000 });
    await c.get('a');
    c.invalidate('a');
    expect(await c.get('a')).toBe(2);
  });

  it('invalidate during in-flight load: new get starts a fresh load, stale result not cached', async () => {
    const ds = [deferred<string>(), deferred<string>()];
    let i = 0;
    const c = createCache(() => ds[i++].promise, { ttlMs: 1000 });
    const old = c.get('a');
    c.invalidate('a');
    const fresh = c.get('a');
    ds[1].resolve('new');
    expect(await fresh).toBe('new');
    ds[0].resolve('old');
    await old;
    expect(await c.get('a')).toBe('new');
    expect(i).toBe(2);
  });

  it('stale load finishing after invalidate is not cached', async () => {
    const d = deferred<string>();
    let n = 0;
    const c = createCache(async (): Promise<string> => (n++ === 0 ? d.promise : 'new'), { ttlMs: 1000 });
    const old = c.get('a');
    c.invalidate('a');
    d.resolve('old');
    await old;
    expect(await c.get('a')).toBe('new');
  });

  it('throws RangeError on invalid options', () => {
    const l = async () => 1;
    for (const ttlMs of [-1, NaN, Infinity, '5' as any, undefined as any]) {
      expect(() => createCache(l, { ttlMs })).toThrow(RangeError);
    }
    expect(() => createCache(l, { ttlMs: 1, now: 5 as any })).toThrow(RangeError);
    expect(() => createCache(l, undefined as any)).toThrow(RangeError);
  });
});
