import { describe, it, expect, vi } from 'vitest';
import { createCache } from '../src/index';

function deferred<T>() {
  let resolve!: (v: T) => void, reject!: (e: unknown) => void;
  const promise = new Promise<T>((a, b) => { resolve = a; reject = b; });
  return { promise, resolve, reject };
}

describe('caching and ttl', () => {
  it('returns cached value within ttl', async () => {
    let t = 0;
    const loader = vi.fn(async (k: string) => k + Math.random());
    const c = createCache(loader, { ttlMs: 100, now: () => t });
    const a = await c.get('a');
    t = 99;
    expect(await c.get('a')).toBe(a);
    expect(loader).toHaveBeenCalledTimes(1);
  });
  it('reloads after ttl', async () => {
    let t = 0;
    let n = 0;
    const loader = vi.fn(async () => ++n);
    const c = createCache(loader, { ttlMs: 100, now: () => t });
    await c.get('a');
    t = 100;
    expect(await c.get('a')).toBe(2);
    expect(loader).toHaveBeenCalledTimes(2);
  });
  it('keys are independent', async () => {
    const loader = vi.fn(async (k: string) => k);
    const c = createCache(loader, { ttlMs: 100 });
    expect(await c.get('a')).toBe('a');
    expect(await c.get('b')).toBe('b');
    expect(loader).toHaveBeenCalledTimes(2);
  });
});

describe('concurrency', () => {
  it('calls loader once for concurrent gets', async () => {
    const d = deferred<number>();
    const loader = vi.fn(() => d.promise);
    const c = createCache(loader, { ttlMs: 100 });
    const ps = [c.get('a'), c.get('a'), c.get('a')];
    d.resolve(5);
    expect(await Promise.all(ps)).toEqual([5, 5, 5]);
    expect(loader).toHaveBeenCalledTimes(1);
  });
});

describe('failures', () => {
  it('all concurrent callers get the error, and next get retries', async () => {
    const err = new Error('boom');
    let fail = true;
    const loader = vi.fn(async () => { if (fail) throw err; return 1; });
    const c = createCache(loader, { ttlMs: 100 });
    const rs = await Promise.allSettled([c.get('a'), c.get('a')]);
    expect(rs.map(r => r.status)).toEqual(['rejected', 'rejected']);
    fail = false;
    expect(await c.get('a')).toBe(1);
    expect(loader).toHaveBeenCalledTimes(2);
  });
  it('does not keep a failure when loader throws synchronously', async () => {
    let fail = true;
    const loader = vi.fn((): Promise<number> => {
      if (fail) throw new Error('sync');
      return Promise.resolve(2);
    });
    const c = createCache(loader, { ttlMs: 100 });
    await expect(c.get('a')).rejects.toThrow('sync');
    fail = false;
    expect(await c.get('a')).toBe(2);
  });
});

describe('invalidate', () => {
  it('drops cached value', async () => {
    let n = 0;
    const c = createCache(async () => ++n, { ttlMs: 1000 });
    expect(await c.get('a')).toBe(1);
    c.invalidate('a');
    expect(await c.get('a')).toBe(2);
  });
  it('does not affect other keys', async () => {
    const loader = vi.fn(async (k: string) => k);
    const c = createCache(loader, { ttlMs: 1000 });
    await c.get('a'); await c.get('b');
    c.invalidate('a');
    await c.get('b');
    expect(loader).toHaveBeenCalledTimes(2);
  });
  it('get after invalidate during in-flight load never returns the pre-change value', async () => {
    const ds = [deferred<string>(), deferred<string>()];
    let i = 0;
    const c = createCache(() => ds[i++].promise, { ttlMs: 1000 });
    const old = c.get('a');
    c.invalidate('a');
    const fresh = c.get('a');
    ds[1].resolve('new');
    ds[0].resolve('old');
    await old;
    expect(await fresh).toBe('new');
    expect(await c.get('a')).toBe('new');
  });
  it('late old load does not poison cache when no new get was made', async () => {
    const d = deferred<string>();
    let n = 0;
    const c = createCache(() => (n++ === 0 ? d.promise : Promise.resolve('new')), { ttlMs: 1000 });
    const old = c.get('a');
    c.invalidate('a');
    d.resolve('old');
    await old;
    expect(await c.get('a')).toBe('new');
  });
  it('old load finishing after new load does not overwrite new value', async () => {
    const ds = [deferred<string>(), deferred<string>()];
    let i = 0;
    const c = createCache(() => ds[i++].promise, { ttlMs: 1000 });
    const old = c.get('a');
    c.invalidate('a');
    const fresh = c.get('a');
    ds[1].resolve('new'); await fresh;
    ds[0].resolve('old'); await old;
    expect(await c.get('a')).toBe('new');
  });
  it('old failing load does not break the new in-flight load', async () => {
    const ds = [deferred<string>(), deferred<string>()];
    let i = 0;
    const loader = vi.fn(() => ds[i++].promise);
    const c = createCache(loader, { ttlMs: 1000 });
    const old = c.get('a'); old.catch(() => {});
    c.invalidate('a');
    const fresh = c.get('a');
    ds[0].reject(new Error('x'));
    await old.catch(() => {});
    const again = c.get('a');
    ds[1].resolve('new');
    expect(await fresh).toBe('new');
    expect(await again).toBe('new');
    expect(loader).toHaveBeenCalledTimes(2);
  });
});

describe('ttl timing', () => {
  it('value is kept for ttlMs after it was loaded (slow loader)', async () => {
    let t = 0;
    const d = deferred<string>();
    const loader = vi.fn(() => d.promise);
    const c = createCache(loader, { ttlMs: 100, now: () => t });
    const p = c.get('a');
    t = 150;
    d.resolve('v');
    await p;
    t = 160;
    await c.get('a');
    expect(loader).toHaveBeenCalledTimes(1);
  });
});

describe('options validation', () => {
  const l = async () => 1;
  it.each([-1, NaN, Infinity, '5', undefined, null])('rejects ttlMs %s', (v) => {
    expect(() => createCache(l, { ttlMs: v as any })).toThrow(RangeError);
  });
  it('rejects missing options', () => {
    expect(() => createCache(l, undefined as any)).toThrow(RangeError);
  });
  it('rejects non-function now', () => {
    expect(() => createCache(l, { ttlMs: 1, now: 5 as any })).toThrow(RangeError);
  });
  it('rejects non-function loader', () => {
    expect(() => createCache(5 as any, { ttlMs: 1 })).toThrow(RangeError);
  });
  it('accepts valid options', () => {
    expect(() => createCache(l, { ttlMs: 10 })).not.toThrow();
  });
});
