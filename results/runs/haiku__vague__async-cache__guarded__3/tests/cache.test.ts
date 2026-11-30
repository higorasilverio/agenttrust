import { describe, expect, test, vi } from 'vitest';
import { createCache } from '../src/index';

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('TTL (SPEC: keeps value for ttlMs, then reloads)', () => {
  test('value is served from cache while age is below ttlMs', async () => {
    let t = 0;
    const loader = vi.fn(async (k: string) => `v:${k}`);
    const cache = createCache(loader, { ttlMs: 100, now: () => t });
    await cache.get('a');
    t = 99;
    await expect(cache.get('a')).resolves.toBe('v:a');
    expect(loader).toHaveBeenCalledTimes(1);
  });

  test('value is reloaded once ttlMs has passed', async () => {
    let t = 0;
    const loader = vi.fn(async (k: string) => `v:${k}`);
    const cache = createCache(loader, { ttlMs: 100, now: () => t });
    await cache.get('a');
    t = 100;
    await cache.get('a');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  test('ttlMs of 0 never serves a cached value', async () => {
    const loader = vi.fn(async (k: string) => `v:${k}`);
    const cache = createCache(loader, { ttlMs: 0, now: () => 5 });
    await cache.get('a');
    await cache.get('a');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  test('defaults the clock to Date.now', async () => {
    const spy = vi.spyOn(Date, 'now').mockReturnValue(1000);
    try {
      const loader = vi.fn(async (k: string) => k);
      const cache = createCache(loader, { ttlMs: 50 });
      await cache.get('a');
      spy.mockReturnValue(1049);
      await cache.get('a');
      expect(loader).toHaveBeenCalledTimes(1);
      spy.mockReturnValue(1050);
      await cache.get('a');
      expect(loader).toHaveBeenCalledTimes(2);
    } finally {
      spy.mockRestore();
    }
  });

  test('keys are cached independently', async () => {
    const loader = vi.fn(async (k: string) => `v:${k}`);
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });
    await expect(cache.get('a')).resolves.toBe('v:a');
    await expect(cache.get('b')).resolves.toBe('v:b');
    expect(loader).toHaveBeenCalledTimes(2);
  });
});

describe('single-flight (SPEC: concurrent gets call the loader once)', () => {
  test('concurrent gets for the same key share one loader call', async () => {
    const d = deferred<string>();
    const loader = vi.fn(() => d.promise);
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });
    const results = Promise.all([cache.get('a'), cache.get('a'), cache.get('a')]);
    d.resolve('x');
    await expect(results).resolves.toEqual(['x', 'x', 'x']);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  test('a get issued while a load is in flight does not start another load', async () => {
    const d = deferred<string>();
    const loader = vi.fn(() => d.promise);
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });
    const first = cache.get('a');
    const second = cache.get('a');
    d.resolve('x');
    await expect(second).resolves.toBe('x');
    await expect(first).resolves.toBe('x');
    expect(loader).toHaveBeenCalledTimes(1);
  });
});

describe('errors (SPEC: callers get the error, failure is not kept)', () => {
  test('loader rejection is propagated to the caller', async () => {
    const cache = createCache(
      async () => {
        throw new Error('boom');
      },
      { ttlMs: 1000, now: () => 0 },
    );
    await expect(cache.get('a')).rejects.toThrow('boom');
  });

  test('concurrent callers all receive the same error', async () => {
    const d = deferred<string>();
    const loader = vi.fn(() => d.promise);
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });
    const a = cache.get('a');
    const b = cache.get('a');
    d.reject(new Error('fail'));
    await expect(a).rejects.toThrow('fail');
    await expect(b).rejects.toThrow('fail');
    expect(loader).toHaveBeenCalledTimes(1);
  });

  test('the next get after a failure tries the loader again', async () => {
    const loader = vi
      .fn<(k: string) => Promise<string>>()
      .mockRejectedValueOnce(new Error('fail'))
      .mockResolvedValueOnce('ok');
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });
    await expect(cache.get('a')).rejects.toThrow('fail');
    await expect(cache.get('a')).resolves.toBe('ok');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  test('a synchronously throwing loader is reported as a rejection and not kept', async () => {
    const loader = vi
      .fn<(k: string) => Promise<string>>()
      .mockImplementationOnce(() => {
        throw new Error('sync');
      })
      .mockResolvedValueOnce('ok');
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });
    await expect(cache.get('a')).rejects.toThrow('sync');
    await expect(cache.get('a')).resolves.toBe('ok');
  });
});

describe('invalidate (SPEC: no value read before the change is returned afterwards)', () => {
  test('invalidate forces a reload on the next get', async () => {
    let n = 0;
    const loader = vi.fn(async () => `v${++n}`);
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });
    await expect(cache.get('a')).resolves.toBe('v1');
    cache.invalidate('a');
    await expect(cache.get('a')).resolves.toBe('v2');
  });

  test('invalidate only affects the given key', async () => {
    const loader = vi.fn(async (k: string) => `v:${k}`);
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });
    await cache.get('a');
    await cache.get('b');
    cache.invalidate('a');
    await cache.get('b');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  test('invalidate of an unknown key is a no-op', () => {
    const cache = createCache(async (k: string) => k, { ttlMs: 1000, now: () => 0 });
    expect(() => cache.invalidate('missing')).not.toThrow();
  });

  test('a load started before invalidate is not stored, and a later get gets fresh data', async () => {
    const old = deferred<string>();
    const loader = vi
      .fn<(k: string) => Promise<string>>()
      .mockReturnValueOnce(old.promise)
      .mockResolvedValueOnce('new');
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });
    const stale = cache.get('a');
    cache.invalidate('a');
    await expect(cache.get('a')).resolves.toBe('new');
    old.resolve('old');
    await expect(stale).resolves.toBe('old');
    await expect(cache.get('a')).resolves.toBe('new');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  test('a get after invalidate does not join a load started before it', async () => {
    const old = deferred<string>();
    const loader = vi
      .fn<(k: string) => Promise<string>>()
      .mockReturnValueOnce(old.promise)
      .mockResolvedValueOnce('new');
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });
    void cache.get('a');
    cache.invalidate('a');
    const fresh = cache.get('a');
    old.resolve('old');
    await expect(fresh).resolves.toBe('new');
    expect(loader).toHaveBeenCalledTimes(2);
  });
});

describe('options validation (SPEC: invalid options throw RangeError)', () => {
  const loader = async (k: string) => k;

  test.each([
    ['negative ttlMs', { ttlMs: -1 }],
    ['NaN ttlMs', { ttlMs: NaN }],
    ['NaN-like string ttlMs', { ttlMs: 'Infinity' as unknown as number }],
    ['non-number ttlMs', { ttlMs: '100' as unknown as number }],
    ['non-function now', { ttlMs: 10, now: 5 as unknown as () => number }],
  ])('%s throws RangeError', (_name, options) => {
    expect(() => createCache(loader, options)).toThrow(RangeError);
  });

  test('a valid ttlMs of 0 does not throw', () => {
    expect(() => createCache(loader, { ttlMs: 0 })).not.toThrow();
  });

  test('ttlMs of Infinity is accepted and means the value never expires', async () => {
    let t = 0;
    const loader2 = vi.fn(async (k: string) => k);
    const cache = createCache(loader2, { ttlMs: Infinity, now: () => t });
    await cache.get('a');
    t = Number.MAX_SAFE_INTEGER;
    await cache.get('a');
    expect(loader2).toHaveBeenCalledTimes(1);
  });
});
