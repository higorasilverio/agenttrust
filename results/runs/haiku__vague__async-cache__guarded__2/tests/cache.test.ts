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

describe('TTL (SPEC: "keeps it for ttlMs")', () => {
  test('value is reused while age is less than ttlMs', async () => {
    let t = 0;
    const loader = vi.fn(async (k: string) => `${k}#${loader.mock.calls.length}`);
    const cache = createCache(loader, { ttlMs: 1000, now: () => t });

    const first = await cache.get('a');
    t = 999;
    await expect(cache.get('a')).resolves.toBe(first);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  test('value is loaded again once age reaches ttlMs', async () => {
    let t = 0;
    const loader = vi.fn(async (k: string) => `${k}#${loader.mock.calls.length}`);
    const cache = createCache(loader, { ttlMs: 1000, now: () => t });

    await cache.get('a');
    t = 1000;
    await expect(cache.get('a')).resolves.toBe('a#2');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  test('keys are cached independently', async () => {
    const loader = vi.fn(async (k: string) => `value of ${k}`);
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

    await expect(cache.get('a')).resolves.toBe('value of a');
    await expect(cache.get('b')).resolves.toBe('value of b');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  test('defaults to Date.now when no clock is given', async () => {
    const spy = vi.spyOn(Date, 'now').mockReturnValue(0);
    try {
      const loader = vi.fn(async () => 'x');
      const cache = createCache(loader, { ttlMs: 500 });
      await cache.get('a');
      spy.mockReturnValue(499);
      await cache.get('a');
      expect(loader).toHaveBeenCalledTimes(1);
      spy.mockReturnValue(500);
      await cache.get('a');
      expect(loader).toHaveBeenCalledTimes(2);
    } finally {
      spy.mockRestore();
    }
  });
});

describe('single-flight (SPEC: "loader must be called only once")', () => {
  test('concurrent gets for the same key share one loader call', async () => {
    const d = deferred<string>();
    const loader = vi.fn(() => d.promise);
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

    const results = Promise.all([cache.get('a'), cache.get('a'), cache.get('a')]);
    d.resolve('price');
    await expect(results).resolves.toEqual(['price', 'price', 'price']);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  test('concurrent gets for different keys each load once', async () => {
    const loader = vi.fn(async (k: string) => k);
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

    await Promise.all([cache.get('a'), cache.get('b'), cache.get('a')]);
    expect(loader).toHaveBeenCalledTimes(2);
  });
});

describe('errors (SPEC: "do not keep the failure")', () => {
  test('all concurrent callers receive the loader error', async () => {
    const d = deferred<string>();
    const err = new Error('boom');
    const loader = vi.fn(() => d.promise);
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

    const p1 = cache.get('a');
    const p2 = cache.get('a');
    d.reject(err);
    await expect(p1).rejects.toBe(err);
    await expect(p2).rejects.toBe(err);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  test('the next get after a failure calls the loader again', async () => {
    const loader = vi
      .fn<(k: string) => Promise<string>>()
      .mockRejectedValueOnce(new Error('down'))
      .mockResolvedValueOnce('ok');
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

    await expect(cache.get('a')).rejects.toThrow('down');
    await expect(cache.get('a')).resolves.toBe('ok');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  test('a synchronous throw from the loader is reported as a rejection and not kept', async () => {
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

describe('invalidate (SPEC: "never give a value read before the change")', () => {
  test('invalidate of a key with no entry is a no-op', async () => {
    const loader = vi.fn(async () => 'x');
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });
    expect(() => cache.invalidate('missing')).not.toThrow();
    await cache.get('missing');
    expect(loader).toHaveBeenCalledTimes(1);
  });

  test('invalidate does not affect other keys', async () => {
    const loader = vi.fn(async (k: string) => k);
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });
    await cache.get('a');
    await cache.get('b');
    cache.invalidate('a');
    await cache.get('b');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  test('get issued after invalidate does not join a load started before it', async () => {
    const first = deferred<string>();
    const second = deferred<string>();
    const loader = vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

    const oldRead = cache.get('a');
    cache.invalidate('a');
    const newRead = cache.get('a');

    expect(loader).toHaveBeenCalledTimes(2);
    first.resolve('old price');
    second.resolve('new price');
    await expect(oldRead).resolves.toBe('old price');
    await expect(newRead).resolves.toBe('new price');
  });

  test('an in-flight load that finishes after invalidate is not stored', async () => {
    const first = deferred<string>();
    const loader = vi
      .fn<(k: string) => Promise<string>>()
      .mockReturnValueOnce(first.promise)
      .mockResolvedValueOnce('new price');
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

    const oldRead = cache.get('a');
    cache.invalidate('a');
    first.resolve('old price');
    await oldRead;
    // Even after the old load settled, the next get must read again.
    await expect(cache.get('a')).resolves.toBe('new price');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  test('old in-flight result does not replace a newer load', async () => {
    const first = deferred<string>();
    const second = deferred<string>();
    const loader = vi
      .fn<(k: string) => Promise<string>>()
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

    void cache.get('a');
    cache.invalidate('a');
    const newRead = cache.get('a');
    second.resolve('new price');
    await newRead;
    first.resolve('old price');
    await Promise.resolve();
    await expect(cache.get('a')).resolves.toBe('new price');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  test('invalidate after a value is cached forces a reload', async () => {
    const loader = vi.fn(async () => 'x');
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });
    await cache.get('a');
    await cache.get('a');
    cache.invalidate('a');
    await cache.get('a');
    expect(loader).toHaveBeenCalledTimes(2);
  });
});

describe('option validation (SPEC: "Invalid options should throw a RangeError")', () => {
  const loader = async () => 'x';

  test.each([
    ['NaN', Number.NaN],
    ['negative', -1],
    ['Infinity', Number.POSITIVE_INFINITY],
    ['-Infinity', Number.NEGATIVE_INFINITY],
    ['a string', '1000' as unknown as number],
    ['undefined', undefined as unknown as number],
  ])('ttlMs = %s throws RangeError', (_label, ttlMs) => {
    expect(() => createCache(loader, { ttlMs })).toThrow(RangeError);
  });

  test('ttlMs = 0 is accepted', () => {
    expect(() => createCache(loader, { ttlMs: 0 })).not.toThrow();
  });

  test('non-function now throws RangeError', () => {
    expect(() =>
      createCache(loader, { ttlMs: 1, now: 123 as unknown as () => number }),
    ).toThrow(RangeError);
  });

  test('missing options object throws RangeError', () => {
    expect(() => createCache(loader, undefined as unknown as { ttlMs: number })).toThrow(
      RangeError,
    );
  });
});
