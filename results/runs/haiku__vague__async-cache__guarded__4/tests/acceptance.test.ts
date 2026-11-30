import { expect, test, vi } from 'vitest';
import { createCache } from '../src/index';

test('acceptance: the first get loads the value', async () => {
  const loader = vi.fn(async (key: string) => `value of ${key}`);
  const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

  await expect(cache.get('a')).resolves.toBe('value of a');
  expect(loader).toHaveBeenCalledTimes(1);
});

test('acceptance: the second get uses the cache', async () => {
  const loader = vi.fn(async (key: string) => `value of ${key}`);
  const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

  await cache.get('a');
  await expect(cache.get('a')).resolves.toBe('value of a');
  expect(loader).toHaveBeenCalledTimes(1);
});

test('acceptance: after invalidate the value is loaded again', async () => {
  const loader = vi.fn(async (key: string) => `value of ${key}`);
  const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

  await cache.get('a');
  cache.invalidate('a');
  await cache.get('a');
  expect(loader).toHaveBeenCalledTimes(2);
});
