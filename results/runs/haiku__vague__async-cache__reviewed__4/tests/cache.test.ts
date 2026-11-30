import { describe, it, expect, vi } from 'vitest';
import { createCache } from '../src/index';

function clock(start = 0) {
  let t = start;
  return {
    now: () => t,
    advance: (ms: number) => {
      t += ms;
    },
  };
}

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('createCache options validation', () => {
  const loader = async (k: string) => k;

  it('throws RangeError for negative or NaN ttlMs', () => {
    expect(() => createCache(loader, { ttlMs: -1 })).toThrow(RangeError);
    expect(() => createCache(loader, { ttlMs: NaN })).toThrow(RangeError);
  });

  it('throws RangeError for non-numeric ttlMs', () => {
    expect(() => createCache(loader, { ttlMs: '100' as unknown as number })).toThrow(RangeError);
  });

  it('throws RangeError when now is not a function', () => {
    expect(() => createCache(loader, { ttlMs: 10, now: 5 as unknown as () => number })).toThrow(
      RangeError,
    );
  });

  it('accepts ttlMs of 0', () => {
    expect(() => createCache(loader, { ttlMs: 0 })).not.toThrow();
  });
});

describe('createCache get', () => {
  it('returns the loaded value', async () => {
    const cache = createCache(async (k: string) => `v:${k}`, { ttlMs: 100, now: () => 0 });
    await expect(cache.get('a')).resolves.toBe('v:a');
  });

  it('reuses the value within ttlMs without calling the loader again', async () => {
    const c = clock();
    const loader = vi.fn(async () => 1);
    const cache = createCache(loader, { ttlMs: 100, now: c.now });

    await cache.get('a');
    c.advance(99);
    await cache.get('a');
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('loads again once ttlMs has passed', async () => {
    const c = clock();
    const loader = vi.fn(async () => loader.mock.calls.length);
    const cache = createCache(loader, { ttlMs: 100, now: c.now });

    await expect(cache.get('a')).resolves.toBe(1);
    c.advance(100);
    await expect(cache.get('a')).resolves.toBe(2);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('with ttlMs 0 never reuses a value', async () => {
    const loader = vi.fn(async () => 'x');
    const cache = createCache(loader, { ttlMs: 0, now: () => 0 });
    await cache.get('a');
    await cache.get('a');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('keeps separate values per key', async () => {
    const loader = vi.fn(async (k: string) => k.toUpperCase());
    const cache = createCache(loader, { ttlMs: 100, now: () => 0 });
    await expect(cache.get('a')).resolves.toBe('A');
    await expect(cache.get('b')).resolves.toBe('B');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('calls the loader only once for concurrent requests to the same key', async () => {
    const d = deferred<string>();
    const loader = vi.fn(() => d.promise);
    const cache = createCache(loader, { ttlMs: 100, now: () => 0 });

    const results = Promise.all([cache.get('a'), cache.get('a'), cache.get('a')]);
    d.resolve('ok');
    await expect(results).resolves.toEqual(['ok', 'ok', 'ok']);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('gives the error to callers and does not keep the failure', async () => {
    const boom = new Error('boom');
    const loader = vi
      .fn<(k: string) => Promise<string>>()
      .mockRejectedValueOnce(boom)
      .mockResolvedValueOnce('recovered');
    const cache = createCache(loader, { ttlMs: 100, now: () => 0 });

    await expect(cache.get('a')).rejects.toBe(boom);
    await expect(cache.get('a')).resolves.toBe('recovered');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('shares a failure with concurrent callers but retries on the next get', async () => {
    const d = deferred<string>();
    const loader = vi
      .fn<(k: string) => Promise<string>>()
      .mockReturnValueOnce(d.promise)
      .mockResolvedValueOnce('ok');
    const cache = createCache(loader, { ttlMs: 100, now: () => 0 });

    const first = cache.get('a');
    const second = cache.get('a');
    d.reject(new Error('fail'));
    await expect(first).rejects.toThrow('fail');
    await expect(second).rejects.toThrow('fail');

    await expect(cache.get('a')).resolves.toBe('ok');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('turns a synchronous throw from the loader into a rejection', async () => {
    const loader = vi
      .fn<(k: string) => Promise<string>>()
      .mockImplementationOnce(() => {
        throw new Error('sync');
      })
      .mockResolvedValueOnce('ok');
    const cache = createCache(loader, { ttlMs: 100, now: () => 0 });

    await expect(cache.get('a')).rejects.toThrow('sync');
    await expect(cache.get('a')).resolves.toBe('ok');
  });
});

describe('createCache invalidate', () => {
  it('forces a reload on the next get after a value was loaded', async () => {
    const loader = vi.fn(async () => loader.mock.calls.length);
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

    await expect(cache.get('a')).resolves.toBe(1);
    cache.invalidate('a');
    await expect(cache.get('a')).resolves.toBe(2);
  });

  it('does not affect other keys', async () => {
    const loader = vi.fn(async (k: string) => k);
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });
    await cache.get('a');
    await cache.get('b');
    cache.invalidate('a');
    await cache.get('b');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('invalidating an unknown key is a no-op', () => {
    const cache = createCache(async () => 1, { ttlMs: 10, now: () => 0 });
    expect(() => cache.invalidate('missing')).not.toThrow();
  });

  it('a get after invalidate does not join a load started before it', async () => {
    const first = deferred<string>();
    const loader = vi
      .fn<(k: string) => Promise<string>>()
      .mockReturnValueOnce(first.promise)
      .mockResolvedValueOnce('new price');
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

    const old = cache.get('a'); // read before the price change
    cache.invalidate('a');
    const fresh = cache.get('a');

    expect(loader).toHaveBeenCalledTimes(2);
    await expect(fresh).resolves.toBe('new price');

    first.resolve('old price');
    await expect(old).resolves.toBe('old price'); // the earlier caller still gets its own result
    await expect(cache.get('a')).resolves.toBe('new price'); // but the cache keeps the new value
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('a load that finishes after invalidate is not stored', async () => {
    const first = deferred<string>();
    const loader = vi
      .fn<(k: string) => Promise<string>>()
      .mockReturnValueOnce(first.promise)
      .mockResolvedValueOnce('new');
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

    const old = cache.get('a');
    cache.invalidate('a');
    first.resolve('stale');
    await old;

    await expect(cache.get('a')).resolves.toBe('new');
    expect(loader).toHaveBeenCalledTimes(2);
  });
});
