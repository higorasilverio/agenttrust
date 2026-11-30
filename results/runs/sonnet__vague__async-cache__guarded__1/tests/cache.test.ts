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

// SPEC: get keeps value for ttlMs, then reloads
test('value is reused within ttl and reloaded after it', async () => {
  let t = 0;
  const loader = vi.fn(async (k: string) => `${k}${t}`);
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

// SPEC: concurrent requests -> one loader call
test('concurrent gets share one loader call', async () => {
  const d = deferred<string>();
  const loader = vi.fn(() => d.promise);
  const cache = createCache(loader, { ttlMs: 100, now: () => 0 });
  const ps = [cache.get('a'), cache.get('a'), cache.get('a')];
  d.resolve('x');
  expect(await Promise.all(ps)).toEqual(['x', 'x', 'x']);
  expect(loader).toHaveBeenCalledTimes(1);
});

// SPEC: loader failure goes to callers, is not kept
test('failure is propagated to all concurrent callers and not cached', async () => {
  const d = deferred<string>();
  const loader = vi.fn<L>().mockReturnValueOnce(d.promise);
  const cache = createCache(loader, { ttlMs: 100, now: () => 0 });
  const p1 = cache.get('a');
  const p2 = cache.get('a');
  d.reject(new Error('boom'));
  await expect(p1).rejects.toThrow('boom');
  await expect(p2).rejects.toThrow('boom');
  loader.mockResolvedValueOnce('ok');
  await expect(cache.get('a')).resolves.toBe('ok');
  expect(loader).toHaveBeenCalledTimes(2);
});

test('synchronous loader throw becomes a rejection and is not cached', async () => {
  const loader = vi.fn<L>().mockImplementationOnce(() => {
    throw new Error('sync');
  });
  const cache = createCache(loader, { ttlMs: 100, now: () => 0 });
  await expect(cache.get('a')).rejects.toThrow('sync');
  loader.mockResolvedValueOnce('ok');
  await expect(cache.get('a')).resolves.toBe('ok');
});

// SPEC: invalidate -> never a value read before the change
test('invalidate during an in-flight load: stale result is not cached and not shared', async () => {
  const old = deferred<string>();
  const fresh = deferred<string>();
  const loader = vi.fn<L>().mockReturnValueOnce(old.promise).mockReturnValueOnce(fresh.promise);
  const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });
  const p1 = cache.get('a');
  cache.invalidate('a');
  const p2 = cache.get('a'); // must not join the stale load
  expect(loader).toHaveBeenCalledTimes(2);
  old.resolve('stale');
  fresh.resolve('fresh');
  expect(await p1).toBe('stale');
  expect(await p2).toBe('fresh');
  expect(await cache.get('a')).toBe('fresh');
  expect(loader).toHaveBeenCalledTimes(2);
});

test('stale load finishing after invalidate does not overwrite newer value', async () => {
  const old = deferred<string>();
  const loader = vi.fn<L>().mockReturnValueOnce(old.promise).mockResolvedValueOnce('fresh');
  const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });
  const p1 = cache.get('a');
  cache.invalidate('a');
  expect(await cache.get('a')).toBe('fresh');
  old.resolve('stale');
  await p1;
  expect(await cache.get('a')).toBe('fresh');
});

test('invalidate of an unknown key is harmless', () => {
  const cache = createCache(async () => 1, { ttlMs: 1 });
  expect(() => cache.invalidate('nope')).not.toThrow();
});

// SPEC: invalid options throw RangeError
test.each([[-1], [NaN], [Infinity], ['5' as unknown as number], [undefined as unknown as number]])(
  'invalid ttlMs %s throws RangeError',
  (ttlMs) => {
    expect(() => createCache(async () => 1, { ttlMs })).toThrow(RangeError);
  },
);

test('missing options or invalid now throws RangeError', () => {
  expect(() => createCache(async () => 1, undefined as never)).toThrow(RangeError);
  expect(() => createCache(async () => 1, { ttlMs: 1, now: 5 as never })).toThrow(RangeError);
});

test('default clock is Date.now', async () => {
  const spy = vi.spyOn(Date, 'now').mockReturnValue(0);
  const loader = vi.fn(async () => 1);
  const cache = createCache(loader, { ttlMs: 10 });
  await cache.get('a');
  spy.mockReturnValue(10);
  await cache.get('a');
  spy.mockRestore();
  expect(loader).toHaveBeenCalledTimes(2);
});
