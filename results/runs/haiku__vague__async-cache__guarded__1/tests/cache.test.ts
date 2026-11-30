import { describe, expect, test, vi } from 'vitest';
import { createCache } from '../src/index';

/** A promise we resolve or reject by hand, to control when a load finishes. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('SPEC: ttl', () => {
  test('a value is served from the cache before ttlMs has passed', async () => {
    let time = 0;
    const loader = vi.fn(async (key: string) => `${key}@${loader.mock.calls.length}`);
    const cache = createCache(loader, { ttlMs: 1000, now: () => time });

    await expect(cache.get('a')).resolves.toBe('a@1');
    time = 999;
    await expect(cache.get('a')).resolves.toBe('a@1');
    expect(loader).toHaveBeenCalledTimes(1);
  });

  test('a value older than ttlMs is loaded again', async () => {
    let time = 0;
    const loader = vi.fn(async (key: string) => `${key}@${loader.mock.calls.length}`);
    const cache = createCache(loader, { ttlMs: 1000, now: () => time });

    await expect(cache.get('a')).resolves.toBe('a@1');
    time = 1000;
    await expect(cache.get('a')).resolves.toBe('a@2');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  test('the ttl of a value is counted from when it was loaded', async () => {
    let time = 0;
    const loader = vi.fn(async (key: string) => `${key}@${loader.mock.calls.length}`);
    const cache = createCache(loader, { ttlMs: 1000, now: () => time });

    await cache.get('a'); // loaded at 0
    time = 600;
    await cache.get('a'); // still cached
    time = 1100; // 1100 ms after load, expired even though 500 ms since last get
    await expect(cache.get('a')).resolves.toBe('a@2');
  });

  test('ttl is per key', async () => {
    let time = 0;
    const loader = vi.fn(async (key: string) => key);
    const cache = createCache(loader, { ttlMs: 100, now: () => time });

    await cache.get('a');
    time = 50;
    await cache.get('b');
    time = 120; // a expired (loaded at 0), b not yet (loaded at 50)
    await cache.get('a');
    await cache.get('b');
    expect(loader.mock.calls.map(([k]) => k)).toEqual(['a', 'b', 'a']);
  });

  test('ttlMs of 0 never serves a cached value', async () => {
    let time = 0;
    const loader = vi.fn(async (key: string) => key);
    const cache = createCache(loader, { ttlMs: 0, now: () => time });

    await cache.get('a');
    await cache.get('a');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  test('defaults to Date.now when now is not given', async () => {
    const realNow = vi.spyOn(Date, 'now');
    try {
      realNow.mockReturnValue(0);
      const loader = vi.fn(async (key: string) => key);
      const cache = createCache(loader, { ttlMs: 1000 });

      await cache.get('a');
      realNow.mockReturnValue(999);
      await cache.get('a');
      expect(loader).toHaveBeenCalledTimes(1);

      realNow.mockReturnValue(1000);
      await cache.get('a');
      expect(loader).toHaveBeenCalledTimes(2);
    } finally {
      realNow.mockRestore();
    }
  });
});

describe('SPEC: concurrent gets share one load', () => {
  test('many concurrent gets for the same key call the loader once', async () => {
    const gate = deferred<string>();
    const loader = vi.fn(() => gate.promise);
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

    const results = Promise.all([cache.get('a'), cache.get('a'), cache.get('a')]);
    gate.resolve('price');

    await expect(results).resolves.toEqual(['price', 'price', 'price']);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  test('concurrent gets for different keys each load', async () => {
    const loader = vi.fn(async (key: string) => `value of ${key}`);
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

    await Promise.all([cache.get('a'), cache.get('b')]);
    expect(loader).toHaveBeenCalledTimes(2);
  });
});

describe('SPEC: loader failure', () => {
  test('concurrent callers all receive the loader error', async () => {
    const gate = deferred<string>();
    const cache = createCache(() => gate.promise, { ttlMs: 1000, now: () => 0 });
    const boom = new Error('pricing down');

    const first = cache.get('a');
    const second = cache.get('a');
    gate.reject(boom);

    await expect(first).rejects.toBe(boom);
    await expect(second).rejects.toBe(boom);
  });

  test('a failure is not kept: the next get calls the loader again', async () => {
    const loader = vi
      .fn<(key: string) => Promise<string>>()
      .mockRejectedValueOnce(new Error('pricing down'))
      .mockResolvedValueOnce('price');
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

    await expect(cache.get('a')).rejects.toThrow('pricing down');
    await expect(cache.get('a')).resolves.toBe('price');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  test('a synchronous throw from the loader is returned as a rejection', async () => {
    const loader = vi.fn((): Promise<string> => {
      throw new Error('sync failure');
    });
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

    await expect(cache.get('a')).rejects.toThrow('sync failure');
    expect(loader).toHaveBeenCalledTimes(1);
  });

  test('a failed reload after invalidate caches nothing, and the next get retries', async () => {
    const loader = vi
      .fn<(key: string) => Promise<string>>()
      .mockResolvedValueOnce('old')
      .mockRejectedValueOnce(new Error('down'))
      .mockResolvedValueOnce('recovered');
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

    await expect(cache.get('a')).resolves.toBe('old');
    cache.invalidate('a');
    await expect(cache.get('a')).rejects.toThrow('down');
    await expect(cache.get('a')).resolves.toBe('recovered');
    expect(loader).toHaveBeenCalledTimes(3);
  });
});

describe('SPEC: invalidate', () => {
  test('invalidate forces the next get to load a new value', async () => {
    let price = 10;
    const loader = vi.fn(async () => price);
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

    await expect(cache.get('a')).resolves.toBe(10);
    price = 12;
    cache.invalidate('a');
    await expect(cache.get('a')).resolves.toBe(12);
  });

  test('invalidate affects only the given key', async () => {
    const loader = vi.fn(async (key: string) => key);
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

    await cache.get('a');
    await cache.get('b');
    cache.invalidate('a');
    await cache.get('a');
    await cache.get('b');
    expect(loader.mock.calls.map(([k]) => k)).toEqual(['a', 'b', 'a']);
  });

  test('invalidate on a key that is not cached is harmless', async () => {
    const loader = vi.fn(async (key: string) => key);
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

    expect(() => cache.invalidate('missing')).not.toThrow();
    await expect(cache.get('a')).resolves.toBe('a');
  });

  test('a get after invalidate never gets a value read before the change, even if that read is still in flight', async () => {
    const oldRead = deferred<string>();
    const newRead = deferred<string>();
    const loader = vi
      .fn<(key: string) => Promise<string>>()
      .mockReturnValueOnce(oldRead.promise)
      .mockReturnValueOnce(newRead.promise);
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

    const before = cache.get('a'); // load starts with the old price
    cache.invalidate('a'); // price changed
    const after = cache.get('a'); // must not join the old load

    expect(loader).toHaveBeenCalledTimes(2);

    oldRead.resolve('old price');
    newRead.resolve('new price');
    await expect(before).resolves.toBe('old price');
    await expect(after).resolves.toBe('new price');
  });

  test('a load that finishes after invalidate is not cached', async () => {
    const oldRead = deferred<string>();
    const loader = vi
      .fn<(key: string) => Promise<string>>()
      .mockReturnValueOnce(oldRead.promise)
      .mockResolvedValueOnce('new price');
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

    const before = cache.get('a');
    cache.invalidate('a');
    oldRead.resolve('old price');
    await expect(before).resolves.toBe('old price');

    // The old read must not be stored: the next get loads again.
    await expect(cache.get('a')).resolves.toBe('new price');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  test('invalidate during a load: the callers that already waited still get the result', async () => {
    const gate = deferred<string>();
    const cache = createCache(() => gate.promise, { ttlMs: 1000, now: () => 0 });

    const waiting = cache.get('a');
    cache.invalidate('a');
    gate.resolve('x');
    await expect(waiting).resolves.toBe('x');
  });
});

describe('SPEC: invalid options throw RangeError', () => {
  const loader = async (key: string) => key;

  test.each([
    ['missing ttlMs', {}],
    ['negative ttlMs', { ttlMs: -1 }],
    ['NaN ttlMs', { ttlMs: Number.NaN }],
    ['string ttlMs', { ttlMs: '1000' }],
    ['non-function now', { ttlMs: 1000, now: 5 }],
  ])('%s', (_name, options) => {
    expect(() => createCache(loader, options as never)).toThrow(RangeError);
  });

  test('missing options object throws RangeError', () => {
    expect(() => createCache(loader, undefined as never)).toThrow(RangeError);
  });

  test('a valid ttlMs of 0 does not throw', () => {
    expect(() => createCache(loader, { ttlMs: 0 })).not.toThrow();
  });
});
