import { describe, it, expect, vi } from 'vitest';
import { createCache } from '../src/index';

function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((a) => {
    resolve = a;
  });
  return { promise, resolve };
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
    await expect(Promise.all([c.get('a'), c.get('a')])).rejects.toThrow('boom');
    expect(await c.get('a')).toBe(2);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('invalidate drops cached value', async () => {
    let v = 1;
    const c = createCache(async () => v, { ttlMs: 1000 });
    expect(await c.get('a')).toBe(1);
    v = 2;
    c.invalidate('a');
    expect(await c.get('a')).toBe(2);
  });

  it('invalidate during in-flight load: stale result is not reused', async () => {
    const d1 = deferred<string>();
    const d2 = deferred<string>();
    const loader = vi
      .fn<(k: string) => Promise<string>>()
      .mockReturnValueOnce(d1.promise)
      .mockReturnValueOnce(d2.promise);
    const c = createCache<string>(loader, { ttlMs: 1000 });
    const p1 = c.get('a');
    await Promise.resolve();
    c.invalidate('a');
    const p2 = c.get('a');
    d2.resolve('new');
    expect(await p2).toBe('new');
    d1.resolve('old');
    await p1;
    expect(await c.get('a')).toBe('new');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('stale in-flight load is not cached when there is no new get', async () => {
    const d1 = deferred<string>();
    const loader = vi
      .fn<(k: string) => Promise<string>>()
      .mockReturnValueOnce(d1.promise)
      .mockResolvedValue('new');
    const c = createCache<string>(loader, { ttlMs: 1000 });
    const p1 = c.get('a');
    c.invalidate('a');
    d1.resolve('old');
    await p1;
    expect(await c.get('a')).toBe('new');
  });

  it('keys are independent', async () => {
    const loader = vi.fn(async (k: string) => k);
    const c = createCache(loader, { ttlMs: 100 });
    await c.get('a');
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
