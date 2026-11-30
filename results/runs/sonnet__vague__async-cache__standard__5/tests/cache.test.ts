import { describe, it, expect, vi } from 'vitest';
import { createCache } from '../src/index';

const deferred = <T>() => {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((a, b) => {
    resolve = a;
    reject = b;
  });
  return { promise, resolve, reject };
};

describe('createCache', () => {
  it('caches within ttl and reloads after', async () => {
    let t = 0;
    let n = 0;
    const c = createCache(async (k) => `${k}${++n}`, { ttlMs: 100, now: () => t });
    expect(await c.get('a')).toBe('a1');
    t = 99;
    expect(await c.get('a')).toBe('a1');
    t = 100;
    expect(await c.get('a')).toBe('a2');
  });

  it('dedupes concurrent loads', async () => {
    const loader = vi.fn(async () => 1);
    const c = createCache(loader, { ttlMs: 100 });
    await Promise.all([c.get('a'), c.get('a'), c.get('a')]);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('keys are independent', async () => {
    const loader = vi.fn(async (k: string) => k);
    const c = createCache(loader, { ttlMs: 100 });
    await Promise.all([c.get('a'), c.get('b')]);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('propagates errors and does not cache them', async () => {
    let n = 0;
    const c = createCache(
      async () => {
        if (++n === 1) throw new Error('boom');
        return n;
      },
      { ttlMs: 100 },
    );
    const [r1, r2] = await Promise.allSettled([c.get('a'), c.get('a')]);
    expect(r1.status).toBe('rejected');
    expect(r2.status).toBe('rejected');
    expect(await c.get('a')).toBe(2);
  });

  it('invalidate drops cached value', async () => {
    let n = 0;
    const c = createCache(async () => ++n, { ttlMs: 1000 });
    expect(await c.get('a')).toBe(1);
    c.invalidate('a');
    expect(await c.get('a')).toBe(2);
  });

  it('invalidate during in-flight load: new get reloads, stale result not cached', async () => {
    const d1 = deferred<string>();
    const d2 = deferred<string>();
    const ds = [d1, d2];
    let i = 0;
    const loader = vi.fn(() => ds[i++].promise);
    const c = createCache(loader, { ttlMs: 1000 });
    const old = c.get('a');
    c.invalidate('a');
    const fresh = c.get('a');
    expect(loader).toHaveBeenCalledTimes(2);
    d2.resolve('new');
    expect(await fresh).toBe('new');
    d1.resolve('old');
    await old;
    expect(await c.get('a')).toBe('new');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('stale in-flight result is not cached when nothing else loaded', async () => {
    const d1 = deferred<string>();
    let n = 0;
    const c = createCache(async () => (n++ === 0 ? d1.promise : 'new'), { ttlMs: 1000 });
    const old = c.get('a');
    c.invalidate('a');
    d1.resolve('old');
    await old;
    expect(await c.get('a')).toBe('new');
  });

  it('failed stale load does not disturb a newer load', async () => {
    const d1 = deferred<string>();
    const d2 = deferred<string>();
    const ds = [d1, d2];
    let i = 0;
    const c = createCache(() => ds[i++].promise, { ttlMs: 1000 });
    const oldP = c.get('a').catch(() => 'err');
    c.invalidate('a');
    const fresh = c.get('a');
    d1.reject(new Error('x'));
    await oldP;
    const again = c.get('a');
    d2.resolve('v');
    expect(await fresh).toBe('v');
    expect(await again).toBe('v');
  });

  it('throws RangeError on invalid options', () => {
    const l = async () => 1;
    for (const ttlMs of [-1, NaN, Infinity, '5' as any, undefined as any]) {
      expect(() => createCache(l, { ttlMs })).toThrow(RangeError);
    }
    expect(() => createCache(l, { ttlMs: 1, now: 5 as any })).toThrow(RangeError);
  });
});
