import { expect, test, vi } from 'vitest';
import { TtlCache } from '../src/ttl-cache';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/** Lets every pending promise callback run. It does not move the injected clock. */
const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

function setup(ttlMs = 1000) {
  let time = 50_000;
  const cache = new TtlCache<string>({ ttlMs, now: () => time });
  return { cache, advance: (ms: number) => void (time += ms) };
}

const loaderOf = (value: string) => vi.fn(async () => value);

test('the first get calls the loader and resolves with its value', async () => {
  const { cache } = setup();
  const loader = loaderOf('alpha');
  await expect(cache.get('sku-1', loader)).resolves.toBe('alpha');
  expect(loader).toHaveBeenCalledTimes(1);
});

test('a fresh value is served without calling the loader', async () => {
  const { cache, advance } = setup();
  await cache.get('sku-1', loaderOf('alpha'));
  advance(400);
  const second = loaderOf('beta');
  await expect(cache.get('sku-1', second)).resolves.toBe('alpha');
  expect(second).not.toHaveBeenCalled();
});

test('a value older than the TTL is loaded again', async () => {
  const { cache, advance } = setup();
  await cache.get('sku-1', loaderOf('alpha'));
  advance(2500);
  const second = loaderOf('beta');
  await expect(cache.get('sku-1', second)).resolves.toBe('beta');
  expect(second).toHaveBeenCalledTimes(1);
  const third = loaderOf('gamma');
  await expect(cache.get('sku-1', third)).resolves.toBe('beta');
  expect(third).not.toHaveBeenCalled();
});

test('TTL boundary: 1 ms before the TTL is fresh, exactly the TTL is expired', async () => {
  const { cache, advance } = setup(1000);
  await cache.get('sku-1', loaderOf('alpha'));
  advance(999);
  const early = loaderOf('beta');
  await expect(cache.get('sku-1', early)).resolves.toBe('alpha');
  expect(early).not.toHaveBeenCalled();
  advance(1);
  const onTime = loaderOf('gamma');
  await expect(cache.get('sku-1', onTime)).resolves.toBe('gamma');
  expect(onTime).toHaveBeenCalledTimes(1);
});

test('two gets for the same key at the same time share one loader call', async () => {
  const { cache } = setup();
  const gate = deferred<string>();
  const first = vi.fn(() => gate.promise);
  const second = loaderOf('other');
  const a = cache.get('sku-1', first);
  const b = cache.get('sku-1', second);
  await settle();
  expect(first).toHaveBeenCalledTimes(1);
  expect(second).not.toHaveBeenCalled();
  gate.resolve('alpha');
  await expect(a).resolves.toBe('alpha');
  await expect(b).resolves.toBe('alpha');
  expect(second).not.toHaveBeenCalled();
});

test('a failed load is not cached', async () => {
  const { cache } = setup();
  const boom = new Error('catalog down');
  const failing = vi.fn(async (): Promise<string> => {
    throw boom;
  });
  await expect(cache.get('sku-1', failing)).rejects.toBe(boom);
  await settle();
  const retry = loaderOf('alpha');
  await expect(cache.get('sku-1', retry)).resolves.toBe('alpha');
  expect(retry).toHaveBeenCalledTimes(1);
});

test('different keys are loaded and stored independently', async () => {
  const { cache } = setup();
  const one = loaderOf('alpha');
  const two = loaderOf('beta');
  const [a, b] = await Promise.all([cache.get('sku-1', one), cache.get('sku-2', two)]);
  expect([a, b]).toEqual(['alpha', 'beta']);
  expect(one).toHaveBeenCalledTimes(1);
  expect(two).toHaveBeenCalledTimes(1);
  await expect(cache.get('sku-2', loaderOf('gamma'))).resolves.toBe('beta');
  await expect(cache.get('sku-1', loaderOf('gamma'))).resolves.toBe('alpha');
});

test('invalidate removes a stored value', async () => {
  const { cache } = setup();
  await cache.get('sku-1', loaderOf('alpha'));
  await cache.get('sku-2', loaderOf('kept'));
  cache.invalidate('sku-1');
  const second = loaderOf('beta');
  await expect(cache.get('sku-1', second)).resolves.toBe('beta');
  expect(second).toHaveBeenCalledTimes(1);
  await expect(cache.get('sku-2', loaderOf('gamma'))).resolves.toBe('kept');
});

test('ttlMs 0 makes the constructor throw RangeError', () => {
  expect(() => new TtlCache<string>({ ttlMs: 0, now: () => 0 })).toThrow(RangeError);
});
