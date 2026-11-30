import { afterEach, expect, test, vi } from 'vitest';
import { createCache } from '../src/index';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

/** A cache with a manual clock and a loader whose loads are finished by the test. */
function setup(ttlMs = 1000) {
  const clock = { time: 0 };
  const loads: Array<ReturnType<typeof deferred<string>> & { key: string }> = [];
  const loader = vi.fn((key: string) => {
    const load = { ...deferred<string>(), key };
    loads.push(load);
    return load.promise;
  });
  const cache = createCache(loader, { ttlMs, now: () => clock.time });
  return { cache, clock, loader, loads };
}

afterEach(() => {
  vi.useRealTimers();
});

test('rule 1: the first get calls the loader with the key', async () => {
  const { cache, loader, loads } = setup();
  const result = cache.get('a');
  await flush();
  loads[0]!.resolve('one');

  await expect(result).resolves.toBe('one');
  expect(loader).toHaveBeenCalledTimes(1);
  expect(loader).toHaveBeenCalledWith('a');
});

test('rule 2: a fresh value is returned without a new load', async () => {
  const { cache, clock, loader, loads } = setup(1000);
  const first = cache.get('a');
  await flush();
  loads[0]!.resolve('one');
  await first;

  clock.time = 999;
  await expect(cache.get('a')).resolves.toBe('one');
  expect(loader).toHaveBeenCalledTimes(1);
});

test('rule 3: an expired value is loaded again', async () => {
  const { cache, clock, loader, loads } = setup(1000);
  const first = cache.get('a');
  await flush();
  loads[0]!.resolve('one');
  await first;

  clock.time = 1001;
  const second = cache.get('a');
  await flush();
  expect(loader).toHaveBeenCalledTimes(2);
  loads[1]!.resolve('two');
  await expect(second).resolves.toBe('two');
});

test('rule 3: when the reload of an expired value fails, the old value is not returned', async () => {
  const { cache, clock, loads } = setup(1000);
  const first = cache.get('a');
  await flush();
  loads[0]!.resolve('one');
  await first;

  clock.time = 1001;
  const second = cache.get('a');
  await flush();
  const boom = new Error('boom');
  loads[1]!.reject(boom);
  await expect(second).rejects.toBe(boom);
});

test('rule 4: calls at the same time share one load', async () => {
  const { cache, loader, loads } = setup();
  const results = [cache.get('a'), cache.get('a'), cache.get('a')];
  await flush();

  expect(loader).toHaveBeenCalledTimes(1);
  loads[0]!.resolve('one');
  await expect(Promise.all(results)).resolves.toEqual(['one', 'one', 'one']);
});

test('rule 5: when the load fails, every waiting caller gets the same error', async () => {
  const { cache, loader, loads } = setup();
  const results = [cache.get('a'), cache.get('a')];
  const outcomes = Promise.allSettled(results);
  await flush();
  const boom = new Error('boom');
  loads[0]!.reject(boom);

  expect(await outcomes).toEqual([
    { status: 'rejected', reason: boom },
    { status: 'rejected', reason: boom },
  ]);
  expect(loader).toHaveBeenCalledTimes(1);
});

test('rule 5: a failure is not cached', async () => {
  const { cache, loader, loads } = setup();
  const first = cache.get('a');
  await flush();
  loads[0]!.reject(new Error('boom'));
  await expect(first).rejects.toThrow('boom');

  const second = cache.get('a');
  await flush();
  expect(loader).toHaveBeenCalledTimes(2);
  loads[1]!.resolve('two');
  await expect(second).resolves.toBe('two');

  await expect(cache.get('a')).resolves.toBe('two');
  expect(loader).toHaveBeenCalledTimes(2);
});

test('rule 6: after invalidate the next get loads again', async () => {
  const { cache, loader, loads } = setup();
  const first = cache.get('a');
  await flush();
  loads[0]!.resolve('one');
  await first;

  cache.invalidate('a');
  const second = cache.get('a');
  await flush();
  expect(loader).toHaveBeenCalledTimes(2);
  loads[1]!.resolve('two');
  await expect(second).resolves.toBe('two');
});

test('rule 6: invalidating an unknown key does nothing', () => {
  const { cache } = setup();
  expect(() => cache.invalidate('nothing')).not.toThrow();
});

test('rule 7: a get after an invalidation does not join a load that started before it', async () => {
  const { cache, loader, loads } = setup();
  const before = cache.get('a');
  await flush();

  cache.invalidate('a');
  const after = cache.get('a');
  await flush();
  expect(loader).toHaveBeenCalledTimes(2);

  loads[0]!.resolve('old');
  loads[1]!.resolve('new');
  await expect(after).resolves.toBe('new');
  await before;
});

test('rule 7: the result of a load that started before an invalidation is not stored', async () => {
  const { cache, loader, loads } = setup();
  const before = cache.get('a');
  await flush();

  cache.invalidate('a');
  loads[0]!.resolve('old');
  await before;
  await flush();

  const after = cache.get('a');
  await flush();
  expect(loader).toHaveBeenCalledTimes(2);
  loads[1]!.resolve('new');
  await expect(after).resolves.toBe('new');
});

test('rule 7: an old load that finishes last does not replace the newer value', async () => {
  const { cache, loader, loads } = setup();
  const before = cache.get('a');
  await flush();

  cache.invalidate('a');
  const after = cache.get('a');
  await flush();

  loads[1]!.resolve('new');
  await expect(after).resolves.toBe('new');
  loads[0]!.resolve('old');
  await before;
  await flush();

  await expect(cache.get('a')).resolves.toBe('new');
  expect(loader).toHaveBeenCalledTimes(2);
});

test('rule 7: an old load that fails after an invalidation does not remove the newer value', async () => {
  const { cache, loader, loads } = setup();
  const before = cache.get('a').catch(() => 'failed');
  await flush();

  cache.invalidate('a');
  const after = cache.get('a');
  await flush();

  loads[1]!.resolve('new');
  await after;
  loads[0]!.reject(new Error('old boom'));
  await before;
  await flush();

  await expect(cache.get('a')).resolves.toBe('new');
  expect(loader).toHaveBeenCalledTimes(2);
});

test('rule 8: a slow key does not block another key', async () => {
  const { cache, loads } = setup();
  const slow = cache.get('slow');
  const fast = cache.get('fast');
  await flush();

  loads.find((load) => load.key === 'fast')!.resolve('fast value');
  await expect(fast).resolves.toBe('fast value');
  loads.find((load) => load.key === 'slow')!.resolve('slow value');
  await expect(slow).resolves.toBe('slow value');
});

test('rule 8: invalidating one key keeps the other key', async () => {
  const { cache, loader, loads } = setup();
  const a = cache.get('a');
  const b = cache.get('b');
  await flush();
  loads[0]!.resolve('one');
  loads[1]!.resolve('two');
  await Promise.all([a, b]);

  cache.invalidate('a');
  await expect(cache.get('b')).resolves.toBe('two');
  expect(loader).toHaveBeenCalledTimes(2);
});

test('rule 9: uses Date.now when no clock is given', async () => {
  vi.useFakeTimers();
  vi.setSystemTime(1_700_000_000_000);
  let count = 0;
  const loader = vi.fn(async () => `value ${++count}`);
  const cache = createCache(loader, { ttlMs: 1000 });

  await expect(cache.get('a')).resolves.toBe('value 1');
  vi.setSystemTime(1_700_000_000_999);
  await expect(cache.get('a')).resolves.toBe('value 1');
  vi.setSystemTime(1_700_000_001_001);
  await expect(cache.get('a')).resolves.toBe('value 2');
});

test('rule 10: an invalid ttlMs throws RangeError', () => {
  const loader = async () => 'x';
  for (const ttlMs of [-1, Number.NaN]) {
    expect(() => createCache(loader, { ttlMs }), String(ttlMs)).toThrow(RangeError);
  }
});

test('rule 11: two caches do not share values', async () => {
  const one = createCache(async () => 'from one', { ttlMs: 1000, now: () => 0 });
  const two = createCache(async () => 'from two', { ttlMs: 1000, now: () => 0 });

  await expect(one.get('a')).resolves.toBe('from one');
  await expect(two.get('a')).resolves.toBe('from two');
});
