import { describe, it, expect, vi } from 'vitest';
import { createCache } from '../src/index';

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
    const loader = vi.fn(async () => 1);
    const c = createCache(loader, { ttlMs: 100 });
    await Promise.all([c.get('a'), c.get('a'), c.get('a')]);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('does not cache failures', async () => {
    const loader = vi
      .fn<(k: string) => Promise<number>>()
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValue(2);
    const c = createCache(loader, { ttlMs: 100 });
    await expect(c.get('a')).rejects.toThrow('boom');
    expect(await c.get('a')).toBe(2);
  });

  it('shares failure among concurrent callers', async () => {
    const loader = vi.fn(async () => {
      throw new Error('x');
    });
    const c = createCache(loader, { ttlMs: 100 });
    const r = await Promise.allSettled([c.get('a'), c.get('a')]);
    expect(r.every((x) => x.status === 'rejected')).toBe(true);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('invalidate drops cached value', async () => {
    let v = 1;
    const c = createCache(async () => v, { ttlMs: 1000 });
    expect(await c.get('a')).toBe(1);
    v = 2;
    c.invalidate('a');
    expect(await c.get('a')).toBe(2);
  });

  it('invalidate during in-flight load: stale result is not served later', async () => {
    let v = 1;
    const resolvers: Array<() => void> = [];
    const loader = vi.fn((_k: string) => {
      const val = v;
      return new Promise<number>((r) => resolvers.push(() => r(val)));
    });
    const c = createCache(loader, { ttlMs: 1000 });
    const first = c.get('a');
    await Promise.resolve();
    await Promise.resolve();
    v = 2;
    c.invalidate('a');
    const second = c.get('a');
    await Promise.resolve();
    await Promise.resolve();
    expect(loader).toHaveBeenCalledTimes(2);
    resolvers[1]();
    expect(await second).toBe(2);
    resolvers[0]();
    expect(await first).toBe(1);
    expect(await c.get('a')).toBe(2);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('invalidate during in-flight load without new get does not store stale', async () => {
    let v = 1;
    const loader = vi.fn(async () => v);
    const c = createCache(loader, { ttlMs: 1000 });
    const p = c.get('a');
    c.invalidate('a');
    await p;
    v = 2;
    expect(await c.get('a')).toBe(2);
  });

  it('keys are independent', async () => {
    const loader = vi.fn(async (k: string) => k);
    const c = createCache(loader, { ttlMs: 100 });
    await c.get('a');
    await c.get('b');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('rejects invalid options', () => {
    const l = async () => 1;
    for (const ttlMs of [-1, NaN, Infinity, '5' as any, undefined as any]) {
      expect(() => createCache(l, { ttlMs })).toThrow(RangeError);
    }
    expect(() => createCache(l, { ttlMs: 1, now: 5 as any })).toThrow(RangeError);
  });
});
