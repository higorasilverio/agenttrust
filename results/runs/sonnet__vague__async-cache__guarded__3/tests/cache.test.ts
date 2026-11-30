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

test('ttl: value is reused before ttlMs and reloaded after', async () => {
  let t = 0;
  const loader = vi.fn(async (k: string) => k + t);
  const cache = createCache(loader, { ttlMs: 100, now: () => t });
  expect(await cache.get('a')).toBe('a0');
  t = 99;
  expect(await cache.get('a')).toBe('a0');
  t = 100;
  expect(await cache.get('a')).toBe('a100');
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
  const loader = vi.fn((_k: string) => d.promise);
  const cache = createCache(loader, { ttlMs: 100, now: () => 0 });
  const ps = [cache.get('a'), cache.get('a'), cache.get('a')];
  d.resolve('x');
  expect(await Promise.all(ps)).toEqual(['x', 'x', 'x']);
  expect(loader).toHaveBeenCalledTimes(1);
});

test('failure is propagated to all callers and not cached', async () => {
  const d = deferred<string>();
  const loader = vi.fn<(k: string) => Promise<string>>();
  loader.mockReturnValueOnce(d.promise);
  loader.mockResolvedValue('ok');
  const cache = createCache(loader, { ttlMs: 100, now: () => 0 });
  const p1 = cache.get('a');
  const p2 = cache.get('a');
  d.reject(new Error('boom'));
  await expect(p1).rejects.toThrow('boom');
  await expect(p2).rejects.toThrow('boom');
  await expect(cache.get('a')).resolves.toBe('ok');
  expect(loader).toHaveBeenCalledTimes(2);
});

test('synchronous loader throw becomes a rejection and is not cached', async () => {
  const loader = vi.fn<(k: string) => Promise<string>>();
  loader.mockImplementationOnce(() => {
    throw new Error('sync');
  });
  loader.mockResolvedValue('ok');
  const cache = createCache(loader, { ttlMs: 100, now: () => 0 });
  await expect(cache.get('a')).rejects.toThrow('sync');
  await expect(cache.get('a')).resolves.toBe('ok');
});

test('invalidate during an in-flight load: later get never sees the old value', async () => {
  const old = deferred<string>();
  const loader = vi.fn<(k: string) => Promise<string>>();
  loader.mockReturnValueOnce(old.promise);
  loader.mockResolvedValue('new');
  const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });
  const p1 = cache.get('a');
  cache.invalidate('a');
  expect(await cache.get('a')).toBe('new');
  old.resolve('old');
  await p1;
  await Promise.resolve();
  expect(await cache.get('a')).toBe('new');
  expect(loader).toHaveBeenCalledTimes(2);
});

test('invalidate during an in-flight load without new get: stale result is not stored', async () => {
  const old = deferred<string>();
  const loader = vi.fn<(k: string) => Promise<string>>();
  loader.mockReturnValueOnce(old.promise);
  loader.mockResolvedValue('new');
  const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });
  const p1 = cache.get('a');
  cache.invalidate('a');
  old.resolve('old');
  await p1;
  await expect(cache.get('a')).resolves.toBe('new');
});

test('invalidate of unknown key is harmless', () => {
  const cache = createCache(async () => 1, { ttlMs: 1 });
  expect(() => cache.invalidate('nope')).not.toThrow();
});

test('invalid options throw RangeError', () => {
  const l = async () => 1;
  for (const ttlMs of [-1, NaN, Infinity, '5' as unknown as number]) {
    expect(() => createCache(l, { ttlMs })).toThrow(RangeError);
  }
  expect(() => createCache(l, { ttlMs: 1, now: 5 as unknown as () => number })).toThrow(RangeError);
  expect(() => createCache(l, undefined as never)).toThrow(RangeError);
});
