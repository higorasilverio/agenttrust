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

function setup<V = string>(ttlMs = 200) {
  let time = 7_000;
  const cache = new TtlCache<V>({ ttlMs, now: () => time });
  return { cache, advance: (ms: number) => void (time += ms) };
}

const loaderOf = <V>(value: V) => vi.fn(async () => value);

async function rejection(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error('expected a rejection, but the promise resolved');
}

test('the age counts from the moment the load finished, not from its start', async () => {
  const { cache, advance } = setup(200);
  const gate = deferred<string>();
  const pending = cache.get('rec-a', () => gate.promise);
  await settle();
  advance(350);
  gate.resolve('alpha');
  await expect(pending).resolves.toBe('alpha');
  await settle();

  advance(199);
  const early = loaderOf('beta');
  await expect(cache.get('rec-a', early)).resolves.toBe('alpha');
  expect(early).not.toHaveBeenCalled();

  advance(1);
  const onTime = loaderOf('gamma');
  await expect(cache.get('rec-a', onTime)).resolves.toBe('gamma');
  expect(onTime).toHaveBeenCalledTimes(1);
});

test('reading a value does not make it live longer', async () => {
  const { cache, advance } = setup(200);
  await cache.get('rec-a', loaderOf('alpha'));
  advance(150);
  await expect(cache.get('rec-a', loaderOf('beta'))).resolves.toBe('alpha');
  advance(50);
  const late = loaderOf('gamma');
  await expect(cache.get('rec-a', late)).resolves.toBe('gamma');
  expect(late).toHaveBeenCalledTimes(1);
});

test('a small fractional TTL keeps the same boundary', async () => {
  const { cache, advance } = setup(0.5);
  await cache.get('rec-a', loaderOf('alpha'));
  advance(0.25);
  await expect(cache.get('rec-a', loaderOf('beta'))).resolves.toBe('alpha');
  advance(0.25);
  await expect(cache.get('rec-a', loaderOf('gamma'))).resolves.toBe('gamma');
});

test('undefined and null are stored like any other value', async () => {
  const { cache } = setup<string | undefined | null>();
  await expect(cache.get('rec-u', loaderOf(undefined))).resolves.toBeUndefined();
  const again = loaderOf<string | undefined | null>('should not load');
  await expect(cache.get('rec-u', again)).resolves.toBeUndefined();
  expect(again).not.toHaveBeenCalled();

  await expect(cache.get('rec-n', loaderOf(null))).resolves.toBeNull();
  const againNull = loaderOf<string | undefined | null>('should not load');
  await expect(cache.get('rec-n', againNull)).resolves.toBeNull();
  expect(againNull).not.toHaveBeenCalled();
});

test('five callers at the same time: one load, one value for all', async () => {
  const { cache } = setup();
  const gate = deferred<string>();
  const loaders = [0, 1, 2, 3, 4].map(() => vi.fn(() => gate.promise));
  const results = loaders.map((loader) => cache.get('rec-a', loader));
  await settle();
  expect(loaders.reduce((sum, loader) => sum + loader.mock.calls.length, 0)).toBe(1);
  expect(loaders[0]).toHaveBeenCalledTimes(1);
  gate.resolve('alpha');
  expect(await Promise.all(results)).toEqual(['alpha', 'alpha', 'alpha', 'alpha', 'alpha']);
});

test('every waiting caller gets the same error, and nothing is stored', async () => {
  const { cache } = setup();
  const gate = deferred<string>();
  const boom = { reason: 'catalog down' };
  const first = vi.fn(() => gate.promise);
  const second = loaderOf('unused');
  const a = rejection(cache.get('rec-a', first));
  const b = rejection(cache.get('rec-a', second));
  await settle();
  gate.reject(boom);
  expect(await a).toBe(boom);
  expect(await b).toBe(boom);
  expect(first).toHaveBeenCalledTimes(1);
  expect(second).not.toHaveBeenCalled();
  await settle();

  const retry = loaderOf('alpha');
  await expect(cache.get('rec-a', retry)).resolves.toBe('alpha');
  expect(retry).toHaveBeenCalledTimes(1);
});

test('callers of an expired key share one new load', async () => {
  const { cache, advance } = setup(200);
  await cache.get('rec-a', loaderOf('alpha'));
  advance(200);
  const gate = deferred<string>();
  const first = vi.fn(() => gate.promise);
  const second = loaderOf('unused');
  const a = cache.get('rec-a', first);
  const b = cache.get('rec-a', second);
  await settle();
  expect(first).toHaveBeenCalledTimes(1);
  expect(second).not.toHaveBeenCalled();
  gate.resolve('beta');
  expect(await Promise.all([a, b])).toEqual(['beta', 'beta']);
});

test('an expired value is not served when the new load fails', async () => {
  const { cache, advance } = setup(200);
  await cache.get('rec-a', loaderOf('alpha'));
  advance(500);
  const boom = new Error('catalog down');
  const error = await rejection(
    cache.get('rec-a', async (): Promise<string> => {
      throw boom;
    }),
  );
  expect(error).toBe(boom);
  await settle();
  const retry = loaderOf('beta');
  await expect(cache.get('rec-a', retry)).resolves.toBe('beta');
  expect(retry).toHaveBeenCalledTimes(1);
});

test('invalidate during a load: the waiting caller gets the result, but it is not stored', async () => {
  const { cache } = setup();
  const gate = deferred<string>();
  const pending = cache.get('rec-a', () => gate.promise);
  await settle();
  cache.invalidate('rec-a');
  gate.resolve('alpha');
  await expect(pending).resolves.toBe('alpha');
  await settle();

  const next = loaderOf('beta');
  await expect(cache.get('rec-a', next)).resolves.toBe('beta');
  expect(next).toHaveBeenCalledTimes(1);
});

test('a get after invalidate starts a new load and never joins the old one', async () => {
  const { cache } = setup();
  const oldGate = deferred<string>();
  const newGate = deferred<string>();
  const a = cache.get('rec-a', () => oldGate.promise);
  await settle();
  cache.invalidate('rec-a');

  const second = vi.fn(() => newGate.promise);
  const b = cache.get('rec-a', second);
  await settle();
  expect(second).toHaveBeenCalledTimes(1);

  // The old load ends while the new one still runs. It must not be stored and must not end the new load.
  oldGate.resolve('old');
  await expect(a).resolves.toBe('old');
  await settle();

  const third = loaderOf('unused');
  const c = cache.get('rec-a', third);
  await settle();
  expect(third).not.toHaveBeenCalled();

  newGate.resolve('new');
  await expect(b).resolves.toBe('new');
  await expect(c).resolves.toBe('new');
  await settle();

  const fourth = loaderOf('unused');
  await expect(cache.get('rec-a', fourth)).resolves.toBe('new');
  expect(fourth).not.toHaveBeenCalled();
});

test('an invalidated load that fails does not disturb the new load', async () => {
  const { cache } = setup();
  const oldGate = deferred<string>();
  const newGate = deferred<string>();
  const boom = new Error('old load failed');
  const a = rejection(cache.get('rec-a', () => oldGate.promise));
  await settle();
  cache.invalidate('rec-a');
  const b = cache.get('rec-a', () => newGate.promise);
  await settle();

  oldGate.reject(boom);
  expect(await a).toBe(boom);
  await settle();

  const third = loaderOf('unused');
  const c = cache.get('rec-a', third);
  await settle();
  expect(third).not.toHaveBeenCalled();
  newGate.resolve('new');
  expect(await Promise.all([b, c])).toEqual(['new', 'new']);
});

test('invalidate only touches its own key, and an unknown key is fine', async () => {
  const { cache } = setup();
  expect(cache.invalidate('never-seen')).toBeUndefined();
  await cache.get('rec-a', loaderOf('alpha'));
  expect(() => cache.invalidate('rec-b')).not.toThrow();
  expect(() => cache.invalidate('')).not.toThrow();
  const again = loaderOf('unused');
  await expect(cache.get('rec-a', again)).resolves.toBe('alpha');
  expect(again).not.toHaveBeenCalled();
});

test('invalid ttlMs makes the constructor throw RangeError', () => {
  for (const ttlMs of [-1, -0.5, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
    expect(() => new TtlCache<string>({ ttlMs, now: () => 0 }), `ttlMs ${ttlMs}`).toThrow(RangeError);
  }
  expect(() => new TtlCache<string>({ ttlMs: 0.001, now: () => 0 })).not.toThrow();
  expect(() => new TtlCache<string>({ ttlMs: 1, now: () => 0 })).not.toThrow();
});

test('a key that is not a non-empty string is rejected with TypeError and the loader is not called', async () => {
  const { cache } = setup();
  for (const key of ['', 42, null, undefined, {}]) {
    const loader = loaderOf('unused');
    // Works for a rejected promise and for a synchronous throw.
    const error = await rejection((async () => cache.get(key as never, loader))());
    expect(error, `key ${String(key)}`).toBeInstanceOf(TypeError);
    expect(loader).not.toHaveBeenCalled();
  }
  await expect(cache.get(' ', loaderOf('blank is a key'))).resolves.toBe('blank is a key');
});
