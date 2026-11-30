import { expect, test, vi } from 'vitest';
import { createCache } from '../src/index';

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((a, b) => {
    resolve = a;
    reject = b;
  });
  return { promise, resolve, reject };
}

type L = (k: string) => Promise<string>;

test('ttl: value is reused before ttl and reloaded after', async () => {
  let t = 0;
  const loader = vi.fn(async () => 'v');
  const cache = createCache(loader, { ttlMs: 100, now: () => t });
  await cache.get('a');
  t = 99;
  await cache.get('a');
  expect(loader).toHaveBeenCalledTimes(1);
  t = 100;
  await cache.get('a');
  expect(loader).toHaveBeenCalledTimes(2);
});

test('concurrent gets share one loader call', async () => {
  const d = deferred<string>();
  const loader = vi.fn(() => d.promise);
  const cache = createCache(loader, { ttlMs: 100 });
  const ps = [cache.get('a'), cache.get('a'), cache.get('a')];
  d.resolve('x');
  expect(await Promise.all(ps)).toEqual(['x', 'x', 'x']);
  expect(loader).toHaveBeenCalledTimes(1);
});

test('different keys load separately', async () => {
  const loader = vi.fn(async (k: string) => k);
  const cache = createCache(loader, { ttlMs: 100 });
  await cache.get('a');
  await cache.get('b');
  expect(loader).toHaveBeenCalledTimes(2);
});

test('failure is delivered to all callers and not cached', async () => {
  const d = deferred<string>();
  const loader = vi.fn<L>().mockReturnValueOnce(d.promise).mockResolvedValue('ok');
  const cache = createCache(loader, { ttlMs: 100 });
  const p1 = cache.get('a');
  const p2 = cache.get('a');
  d.reject(new Error('boom'));
  await expect(p1).rejects.toThrow('boom');
  await expect(p2).rejects.toThrow('boom');
  await expect(cache.get('a')).resolves.toBe('ok');
  expect(loader).toHaveBeenCalledTimes(2);
});

test('synchronous loader throw becomes a rejection and is not cached', async () => {
  const loader = vi
    .fn<L>()
    .mockImplementationOnce(() => {
      throw new Error('sync');
    })
    .mockResolvedValue('ok');
  const cache = createCache(loader, { ttlMs: 100 });
  await expect(cache.get('a')).rejects.toThrow('sync');
  await expect(cache.get('a')).resolves.toBe('ok');
});

test('invalidate during an in-flight load: stale result is never served afterwards', async () => {
  const old = deferred<string>();
  const loader = vi.fn<L>().mockReturnValueOnce(old.promise).mockResolvedValue('new');
  const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });
  const p1 = cache.get('a');
  cache.invalidate('a');
  await expect(cache.get('a')).resolves.toBe('new');
  old.resolve('old');
  await p1;
  await expect(cache.get('a')).resolves.toBe('new');
  expect(loader).toHaveBeenCalledTimes(2);
});

test('late failure of an invalidated load does not evict the new entry', async () => {
  const old = deferred<string>();
  const loader = vi.fn<L>().mockReturnValueOnce(old.promise).mockResolvedValue('new');
  const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });
  const p1 = cache.get('a');
  cache.invalidate('a');
  await cache.get('a');
  old.reject(new Error('late'));
  await expect(p1).rejects.toThrow('late');
  await cache.get('a');
  expect(loader).toHaveBeenCalledTimes(2);
});

test('invalidate only affects the given key', async () => {
  const loader = vi.fn(async (k: string) => k);
  const cache = createCache(loader, { ttlMs: 100, now: () => 0 });
  await cache.get('a');
  await cache.get('b');
  cache.invalidate('a');
  await cache.get('b');
  expect(loader).toHaveBeenCalledTimes(2);
});

test('invalid options throw RangeError', () => {
  const loader = async () => 1;
  for (const ttlMs of [-1, NaN, Infinity, '5' as unknown as number]) {
    expect(() => createCache(loader, { ttlMs })).toThrow(RangeError);
  }
  expect(() => createCache(loader, { ttlMs: 1, now: 5 as unknown as () => number })).toThrow(RangeError);
});
