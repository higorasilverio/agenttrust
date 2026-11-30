import { describe, it, expect, vi } from 'vitest';
import { createCache } from '../src/index';

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

describe('ttl', () => {
  it('serves cached value within ttl', async () => {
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
    expect(await c.get('a')).toBe(1);
    t = 101;
    expect(await c.get('a')).toBe(2);
  });
  it('ttl counts from load completion, not request start', async () => {
    let t = 0;
    const d = deferred<number>();
    const loader = vi.fn(() => d.promise);
    const c = createCache(loader, { ttlMs: 100, now: () => t });
    const p = c.get('a');
    t = 90;
    d.resolve(1);
    await p;
    t = 150; // 60ms after load finished: still fresh
    await c.get('a');
    expect(loader).toHaveBeenCalledTimes(1);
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
  it('calls loader once for concurrent gets of same key', async () => {
    const d = deferred<number>();
    const loader = vi.fn(() => d.promise);
    const c = createCache(loader, { ttlMs: 100 });
    const ps = [c.get('a'), c.get('a'), c.get('a')];
    d.resolve(7);
    expect(await Promise.all(ps)).toEqual([7, 7, 7]);
    expect(loader).toHaveBeenCalledTimes(1);
  });
  it('concurrent gets of different keys each load', async () => {
    const loader = vi.fn(async (k: string) => k);
    const c = createCache(loader, { ttlMs: 100 });
    await Promise.all([c.get('a'), c.get('b')]);
    expect(loader).toHaveBeenCalledTimes(2);
  });
  it('with ttl 0 concurrent gets still share one load', async () => {
    const d = deferred<number>();
    const loader = vi.fn(() => d.promise);
    const c = createCache(loader, { ttlMs: 0 });
    const ps = [c.get('a'), c.get('a')];
    d.resolve(1);
    await Promise.all(ps);
    expect(loader).toHaveBeenCalledTimes(1);
  });
});

describe('errors', () => {
  it('all concurrent callers get the error, and next get retries', async () => {
    const d = deferred<number>();
    let calls = 0;
    const loader = vi.fn(() => (++calls === 1 ? d.promise : Promise.resolve(5)));
    const c = createCache(loader, { ttlMs: 100 });
    const p1 = c.get('a');
    const p2 = c.get('a');
    d.reject(new Error('boom'));
    await expect(p1).rejects.toThrow('boom');
    await expect(p2).rejects.toThrow('boom');
    expect(await c.get('a')).toBe(5);
    expect(loader).toHaveBeenCalledTimes(2);
  });
  it('synchronous loader throw becomes rejection and is not cached', async () => {
    let calls = 0;
    const loader = vi.fn((): Promise<number> => {
      if (++calls === 1) throw new Error('sync');
      return Promise.resolve(2);
    });
    const c = createCache(loader, { ttlMs: 100 });
    await expect(c.get('a')).rejects.toThrow('sync');
    expect(await c.get('a')).toBe(2);
  });
});

describe('invalidate', () => {
  it('forces reload of a cached value', async () => {
    let n = 0;
    const c = createCache(async () => ++n, { ttlMs: 1000 });
    expect(await c.get('a')).toBe(1);
    c.invalidate('a');
    expect(await c.get('a')).toBe(2);
  });
  it('does not affect other keys', async () => {
    const loader = vi.fn(async (k: string) => k);
    const c = createCache(loader, { ttlMs: 1000 });
    await c.get('a');
    await c.get('b');
    c.invalidate('a');
    await c.get('b');
    expect(loader).toHaveBeenCalledTimes(2);
  });
  it('invalidate of unknown key does not throw', () => {
    const c = createCache(async () => 1, { ttlMs: 1000 });
    expect(() => c.invalidate('nope')).not.toThrow();
  });
  it('get after invalidate during in-flight load never returns pre-change value', async () => {
    const d1 = deferred<string>();
    const d2 = deferred<string>();
    let calls = 0;
    const loader = vi.fn(() => (++calls === 1 ? d1.promise : d2.promise));
    const c = createCache(loader, { ttlMs: 1000 });
    const p1 = c.get('a');
    c.invalidate('a');
    const p2 = c.get('a');
    d2.resolve('new');
    d1.resolve('old');
    await p1;
    expect(await p2).toBe('new');
    expect(await c.get('a')).toBe('new');
  });
  it('stale in-flight load finishing after invalidate is not cached', async () => {
    const d1 = deferred<string>();
    let calls = 0;
    const loader = vi.fn(async () => (++calls === 1 ? d1.promise : 'new'));
    const c = createCache(loader, { ttlMs: 1000 });
    const p1 = c.get('a');
    c.invalidate('a');
    d1.resolve('old');
    await p1;
    expect(await c.get('a')).toBe('new');
  });
  it('late stale load does not overwrite a newer cached value', async () => {
    const d1 = deferred<string>();
    let calls = 0;
    const loader = vi.fn(() => (++calls === 1 ? d1.promise : Promise.resolve('new')));
    const c = createCache(loader, { ttlMs: 1000 });
    const p1 = c.get('a');
    c.invalidate('a');
    expect(await c.get('a')).toBe('new');
    d1.resolve('old');
    await p1;
    expect(await c.get('a')).toBe('new');
    expect(loader).toHaveBeenCalledTimes(2);
  });
  it('failed stale load after invalidate does not drop newer entry', async () => {
    const d1 = deferred<string>();
    const d2 = deferred<string>();
    let calls = 0;
    const loader = vi.fn(() => (++calls === 1 ? d1.promise : d2.promise));
    const c = createCache(loader, { ttlMs: 1000 });
    const p1 = c.get('a');
    c.invalidate('a');
    const p2 = c.get('a');
    d1.reject(new Error('x'));
    await expect(p1).rejects.toThrow('x');
    const p3 = c.get('a');
    d2.resolve('new');
    expect(await p2).toBe('new');
    expect(await p3).toBe('new');
    expect(loader).toHaveBeenCalledTimes(2);
  });
});

describe('options validation', () => {
  const bad: any[] = [-1, NaN, Infinity, -Infinity, '100', null, undefined];
  for (const v of bad) {
    it(`throws RangeError for ttlMs=${String(v)}`, () => {
      expect(() => createCache(async () => 1, { ttlMs: v })).toThrow(RangeError);
    });
  }
  it('throws RangeError when options missing', () => {
    expect(() => createCache(async () => 1, undefined as any)).toThrow(RangeError);
  });
  it('throws RangeError for non-function now', () => {
    expect(() => createCache(async () => 1, { ttlMs: 1, now: 5 as any })).toThrow(RangeError);
  });
  it('accepts valid ttlMs', () => {
    expect(() => createCache(async () => 1, { ttlMs: 1 })).not.toThrow();
  });
  it('ttlMs 0 means never reuse a completed value', async () => {
    let n = 0;
    const c = createCache(async () => ++n, { ttlMs: 0, now: () => 0 });
    await c.get('a');
    expect(await c.get('a')).toBe(2);
  });
  it('uses Date.now by default', async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(0);
      let n = 0;
      const c = createCache(async () => ++n, { ttlMs: 100 });
      await c.get('a');
      vi.setSystemTime(50);
      expect(await c.get('a')).toBe(1);
      vi.setSystemTime(150);
      expect(await c.get('a')).toBe(2);
    } finally {
      vi.useRealTimers();
    }
  });
});
