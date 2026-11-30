import { expect, test, vi } from 'vitest';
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

type L = (k: string) => Promise<string>;

test('ttl: value is reused before ttlMs and reloaded after', async () => {
  let t = 0;
  const loader = vi.fn(async (k: string) => k + t);
  const cache = createCache(loader, { ttlMs: 100, now: () => t });
  await cache.get('a');
  t = 99;
  await cache.get('a');
  expect(loader).toHaveBeenCalledTimes(1);
  t = 100;
  await expect(cache.get('a')).resolves.toBe('a100');
  expect(loader).toHaveBeenCalledTimes(2);
});

test('keys are cached independently', async () => {
  const loader = vi.fn(async (k: string) => k);
  const cache = createCache(loader, { ttlMs: 100, now: () => 0 });
  await cache.get('a');
  await cache.get('b');
  expect(loader).toHaveBeenCalledTimes(2);
});

test('concurrent gets share one loader call', async () => {
  const d = deferred<string>();
  const loader = vi.fn(() => d.promise);
  const cache = createCache(loader, { ttlMs: 100, now: () => 0 });
  const ps = [cache.get('a'), cache.get('a'), cache.get('a')];
  d.resolve('x');
  await expect(Promise.all(ps)).resolves.toEqual(['x', 'x', 'x']);
  expect(loader).toHaveBeenCalledTimes(1);
});

test('failure: all concurrent callers get the error, and it is not cached', async () => {
  const d = deferred<string>();
  const loader = vi.fn<L>().mockReturnValueOnce(d.promise).mockResolvedValue('ok');
  const cache = createCache(loader, { ttlMs: 100, now: () => 0 });
  const p1 = cache.get('a');
  const p2 = cache.get('a');
  d.reject(new Error('boom'));
  await expect(p1).rejects.toThrow('boom');
  await expect(p2).rejects.toThrow('boom');
  await expect(cache.get('a')).resolves.toBe('ok');
  expect(loader).toHaveBeenCalledTimes(2);
});

test('failure: synchronous loader throw becomes a rejection and is not cached', async () => {
  const loader = vi
    .fn<L>()
    .mockImplementationOnce(() => {
      throw new Error('sync');
    })
    .mockResolvedValue('ok');
  const cache = createCache(loader, { ttlMs: 100, now: () => 0 });
  await expect(cache.get('a')).rejects.toThrow('sync');
  await expect(cache.get('a')).resolves.toBe('ok');
});

test('invalidate during an in-flight load: old value is never returned or cached', async () => {
  const old = deferred<string>();
  const fresh = deferred<string>();
  const loader = vi.fn<L>().mockReturnValueOnce(old.promise).mockReturnValueOnce(fresh.promise);
  const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });
  const p1 = cache.get('a');
  cache.invalidate('a');
  const p2 = cache.get('a'); // must not join the stale load
  expect(loader).toHaveBeenCalledTimes(2);
  old.resolve('stale');
  await p1;
  fresh.resolve('fresh');
  await expect(p2).resolves.toBe('fresh');
  await expect(cache.get('a')).resolves.toBe('fresh');
  expect(loader).toHaveBeenCalledTimes(2);
});

test('stale in-flight load finishing late does not overwrite newer entry', async () => {
  const old = deferred<string>();
  const loader = vi.fn<L>().mockReturnValueOnce(old.promise).mockResolvedValue('fresh');
  const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });
  const p1 = cache.get('a');
  cache.invalidate('a');
  await cache.get('a');
  old.resolve('stale');
  await p1;
  await expect(cache.get('a')).resolves.toBe('fresh');
});

test('invalidate of an unknown key is harmless', () => {
  const cache = createCache(async () => 1, { ttlMs: 1, now: () => 0 });
  expect(() => cache.invalidate('nope')).not.toThrow();
});

test.each([-1, NaN, Infinity, '5' as unknown as number])('invalid ttlMs %s throws RangeError', (ttlMs) => {
  expect(() => createCache(async () => 1, { ttlMs })).toThrow(RangeError);
});

test('invalid now throws RangeError', () => {
  expect(() => createCache(async () => 1, { ttlMs: 1, now: 5 as unknown as () => number })).toThrow(RangeError);
});

test('default clock is Date.now', async () => {
  vi.useFakeTimers();
  try {
    const loader = vi.fn(async () => 1);
    const cache = createCache(loader, { ttlMs: 100 });
    await cache.get('a');
    vi.advanceTimersByTime(101);
    await cache.get('a');
    expect(loader).toHaveBeenCalledTimes(2);
  } finally {
    vi.useRealTimers();
  }
});
