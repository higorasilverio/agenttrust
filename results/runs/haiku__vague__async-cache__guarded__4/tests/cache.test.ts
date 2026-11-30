import { describe, expect, test, vi } from 'vitest';
import { createCache } from '../src/index';

/** A promise we resolve or reject by hand, to control when a load finishes. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/** A manually moved clock. */
function clock(start = 0) {
  let t = start;
  return {
    now: () => t,
    advance: (ms: number) => {
      t += ms;
    },
  };
}

describe('get returns the loaded value and keeps it for ttlMs', () => {
  test('returns the value from the loader', async () => {
    const loader = vi.fn(async (key: string) => `value of ${key}`);
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

    await expect(cache.get('a')).resolves.toBe('value of a');
  });

  test('uses the stored value while it is younger than ttlMs', async () => {
    const c = clock();
    const loader = vi.fn(async () => 'v1');
    const cache = createCache(loader, { ttlMs: 1000, now: c.now });

    await cache.get('a');
    c.advance(999);
    await expect(cache.get('a')).resolves.toBe('v1');
    expect(loader).toHaveBeenCalledTimes(1);
  });

  test('defaults the clock to Date.now', async () => {
    const spy = vi.spyOn(Date, 'now').mockReturnValue(0);
    try {
      const loader = vi.fn(async () => 'v1');
      const cache = createCache(loader, { ttlMs: 1000 });

      await cache.get('a');
      spy.mockReturnValue(500);
      await cache.get('a');
      expect(loader).toHaveBeenCalledTimes(1);

      spy.mockReturnValue(1000);
      await cache.get('a');
      expect(loader).toHaveBeenCalledTimes(2);
    } finally {
      spy.mockRestore();
    }
  });

  test('keeps values per key', async () => {
    const loader = vi.fn(async (key: string) => `value of ${key}`);
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

    await expect(cache.get('a')).resolves.toBe('value of a');
    await expect(cache.get('b')).resolves.toBe('value of b');
    await expect(cache.get('a')).resolves.toBe('value of a');
    expect(loader).toHaveBeenCalledTimes(2);
  });
});

describe('after ttlMs the value is loaded again', () => {
  test('reloads at exactly ttlMs elapsed', async () => {
    const c = clock();
    const loader = vi.fn(async () => `v${loader.mock.calls.length}`);
    const cache = createCache(loader, { ttlMs: 1000, now: c.now });

    await expect(cache.get('a')).resolves.toBe('v1');
    c.advance(1000);
    await expect(cache.get('a')).resolves.toBe('v2');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  test('reloads after ttlMs has passed', async () => {
    const c = clock();
    const loader = vi.fn(async () => `v${loader.mock.calls.length}`);
    const cache = createCache(loader, { ttlMs: 1000, now: c.now });

    await cache.get('a');
    c.advance(5000);
    await expect(cache.get('a')).resolves.toBe('v2');
  });

  test('ttl is measured from the load, not from the last get', async () => {
    const c = clock();
    const loader = vi.fn(async () => `v${loader.mock.calls.length}`);
    const cache = createCache(loader, { ttlMs: 1000, now: c.now });

    await cache.get('a'); // loaded at 0
    c.advance(600);
    await cache.get('a'); // hit, does not refresh
    c.advance(600); // now 1200, age 1200
    await expect(cache.get('a')).resolves.toBe('v2');
  });

  test('ttlMs of 0 means the value is never reused', async () => {
    const loader = vi.fn(async () => 'v');
    const cache = createCache(loader, { ttlMs: 0, now: () => 0 });

    await cache.get('a');
    await cache.get('a');
    expect(loader).toHaveBeenCalledTimes(2);
  });
});

describe('concurrent gets for the same key share one load', () => {
  test('loader is called once for simultaneous gets', async () => {
    const d = deferred<string>();
    const loader = vi.fn(() => d.promise);
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

    const first = cache.get('a');
    const second = cache.get('a');
    const third = cache.get('a');
    d.resolve('v1');

    await expect(Promise.all([first, second, third])).resolves.toEqual(['v1', 'v1', 'v1']);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  test('different keys are loaded separately', async () => {
    const loader = vi.fn(async (key: string) => `value of ${key}`);
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

    await Promise.all([cache.get('a'), cache.get('b')]);
    expect(loader).toHaveBeenCalledTimes(2);
  });
});

describe('loader errors reach the callers and are not kept', () => {
  test('all concurrent callers receive the loader error', async () => {
    const boom = new Error('pricing down');
    const d = deferred<string>();
    const loader = vi.fn(() => d.promise);
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

    const first = cache.get('a');
    const second = cache.get('a');
    d.reject(boom);

    await expect(first).rejects.toBe(boom);
    await expect(second).rejects.toBe(boom);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  test('the next get tries the loader again after a failure', async () => {
    const loader = vi
      .fn<(key: string) => Promise<string>>()
      .mockRejectedValueOnce(new Error('down'))
      .mockResolvedValueOnce('v2');
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

    await expect(cache.get('a')).rejects.toThrow('down');
    await expect(cache.get('a')).resolves.toBe('v2');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  test('a synchronous throw from the loader becomes a rejection and is not kept', async () => {
    const loader = vi
      .fn<(key: string) => Promise<string>>()
      .mockImplementationOnce(() => {
        throw new Error('sync boom');
      })
      .mockResolvedValueOnce('ok');
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

    await expect(cache.get('a')).rejects.toThrow('sync boom');
    await expect(cache.get('a')).resolves.toBe('ok');
  });
});

describe('invalidate makes older values unreachable', () => {
  test('get after invalidate loads again', async () => {
    const loader = vi.fn(async () => `v${loader.mock.calls.length}`);
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

    await cache.get('a');
    cache.invalidate('a');
    await expect(cache.get('a')).resolves.toBe('v2');
  });

  test('invalidate only affects the given key', async () => {
    const loader = vi.fn(async (key: string) => `value of ${key}`);
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

    await cache.get('a');
    await cache.get('b');
    cache.invalidate('a');
    await cache.get('b');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  test('get after invalidate does not join a load started before it', async () => {
    const first = deferred<string>();
    const second = deferred<string>();
    const loader = vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

    const old = cache.get('a'); // load 1 in progress, reads the old price
    cache.invalidate('a');
    const fresh = cache.get('a'); // must start load 2

    expect(loader).toHaveBeenCalledTimes(2);
    second.resolve('new price');
    first.resolve('old price');

    await expect(fresh).resolves.toBe('new price');
    await expect(old).resolves.toBe('old price');
  });

  test('a load that finishes after invalidate is not stored', async () => {
    const first = deferred<string>();
    const loader = vi.fn().mockReturnValueOnce(first.promise).mockResolvedValueOnce('new price');
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

    const old = cache.get('a');
    cache.invalidate('a');
    first.resolve('old price');
    await old;

    // The old result must not be served from the cache.
    await expect(cache.get('a')).resolves.toBe('new price');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  test('a stale load that finishes after invalidate does not overwrite a newer load', async () => {
    const first = deferred<string>();
    const second = deferred<string>();
    const loader = vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

    void cache.get('a');
    cache.invalidate('a');
    const fresh = cache.get('a');
    second.resolve('new price');
    await fresh;
    first.resolve('old price');
    await Promise.resolve();

    await expect(cache.get('a')).resolves.toBe('new price');
    expect(loader).toHaveBeenCalledTimes(2);
  });
});

describe('invalid options throw RangeError', () => {
  const loader = async () => 'v';

  test('negative ttlMs', () => {
    expect(() => createCache(loader, { ttlMs: -1 })).toThrow(RangeError);
  });

  test('NaN ttlMs', () => {
    expect(() => createCache(loader, { ttlMs: NaN })).toThrow(RangeError);
  });

  test('infinite ttlMs', () => {
    expect(() => createCache(loader, { ttlMs: Infinity })).toThrow(RangeError);
  });

  test('non-function now', () => {
    expect(() => createCache(loader, { ttlMs: 1000, now: 42 as unknown as () => number })).toThrow(
      RangeError,
    );
  });

  test('valid options do not throw', () => {
    expect(() => createCache(loader, { ttlMs: 0 })).not.toThrow();
    expect(() => createCache(loader, { ttlMs: 1000, now: () => 0 })).not.toThrow();
  });
});
