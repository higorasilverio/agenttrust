import { describe, it, expect } from 'vitest';
import { createCache } from '../src/index';

function fakeClock(start = 0) {
  let t = start;
  return {
    now: () => t,
    advance: (ms: number) => {
      t += ms;
    },
  };
}

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('createCache options', () => {
  it('throws RangeError for invalid ttlMs', () => {
    const loader = async () => 1;
    expect(() => createCache(loader, { ttlMs: -1 })).toThrow(RangeError);
    expect(() => createCache(loader, { ttlMs: NaN })).toThrow(RangeError);
    expect(() => createCache(loader, { ttlMs: Infinity })).toThrow(RangeError);
  });

  it('throws RangeError when now is not a function', () => {
    const loader = async () => 1;
    expect(() => createCache(loader, { ttlMs: 10, now: 5 as unknown as () => number })).toThrow(
      RangeError,
    );
  });
});

describe('get', () => {
  it('returns the loaded value and does not reload within ttlMs', async () => {
    const clock = fakeClock();
    let calls = 0;
    const cache = createCache(async (key: string) => {
      calls++;
      return `${key}-${calls}`;
    }, { ttlMs: 100, now: clock.now });

    expect(await cache.get('a')).toBe('a-1');
    clock.advance(99);
    expect(await cache.get('a')).toBe('a-1');
    expect(calls).toBe(1);
  });

  it('reloads once the value is older than ttlMs', async () => {
    const clock = fakeClock();
    let calls = 0;
    const cache = createCache(async () => ++calls, { ttlMs: 100, now: clock.now });

    expect(await cache.get('a')).toBe(1);
    clock.advance(100);
    expect(await cache.get('a')).toBe(2);
    expect(calls).toBe(2);
  });

  it('keeps keys separate', async () => {
    const cache = createCache(async (key: string) => key.toUpperCase(), { ttlMs: 1000 });
    expect(await cache.get('x')).toBe('X');
    expect(await cache.get('y')).toBe('Y');
  });

  it('calls the loader only once for concurrent requests for the same key', async () => {
    let calls = 0;
    const d = deferred<number>();
    const cache = createCache(() => {
      calls++;
      return d.promise;
    }, { ttlMs: 1000 });

    const results = Promise.all([cache.get('a'), cache.get('a'), cache.get('a')]);
    d.resolve(42);
    expect(await results).toEqual([42, 42, 42]);
    expect(calls).toBe(1);
  });

  it('gives the error to callers and does not keep the failure', async () => {
    let calls = 0;
    const cache = createCache(async () => {
      calls++;
      if (calls === 1) throw new Error('boom');
      return 'ok';
    }, { ttlMs: 1000 });

    await expect(cache.get('a')).rejects.toThrow('boom');
    expect(await cache.get('a')).toBe('ok');
    expect(calls).toBe(2);
  });

  it('shares a failure with concurrent callers, then retries on the next get', async () => {
    let calls = 0;
    const d = deferred<string>();
    const cache = createCache(() => {
      calls++;
      return calls === 1 ? d.promise : Promise.resolve('fresh');
    }, { ttlMs: 1000 });

    const first = cache.get('a');
    const second = cache.get('a');
    d.reject(new Error('down'));
    await expect(first).rejects.toThrow('down');
    await expect(second).rejects.toThrow('down');
    expect(await cache.get('a')).toBe('fresh');
    expect(calls).toBe(2);
  });

  it('turns a synchronous loader throw into a rejection', async () => {
    const cache = createCache((): Promise<number> => {
      throw new Error('sync');
    }, { ttlMs: 1000 });
    await expect(cache.get('a')).rejects.toThrow('sync');
  });
});

describe('invalidate', () => {
  it('makes the next get load a new value', async () => {
    let calls = 0;
    const cache = createCache(async () => ++calls, { ttlMs: 10_000 });

    expect(await cache.get('a')).toBe(1);
    cache.invalidate('a');
    expect(await cache.get('a')).toBe(2);
  });

  it('does not affect other keys', async () => {
    let calls = 0;
    const cache = createCache(async () => ++calls, { ttlMs: 10_000 });
    await cache.get('a');
    await cache.get('b');
    cache.invalidate('a');
    await cache.get('b');
    expect(calls).toBe(2);
  });

  it('a load that started before invalidate is not stored', async () => {
    const d1 = deferred<string>();
    let calls = 0;
    const cache = createCache(() => {
      calls++;
      return calls === 1 ? d1.promise : Promise.resolve('new price');
    }, { ttlMs: 10_000 });

    const old = cache.get('a');
    cache.invalidate('a');
    expect(await cache.get('a')).toBe('new price');

    d1.resolve('old price');
    await old;
    // The stale load finished late; it must not overwrite the newer value.
    expect(await cache.get('a')).toBe('new price');
    expect(calls).toBe(2);
  });

  it('a get after invalidate never joins a load started before it', async () => {
    const d1 = deferred<string>();
    let calls = 0;
    const cache = createCache(() => {
      calls++;
      return calls === 1 ? d1.promise : Promise.resolve('after change');
    }, { ttlMs: 10_000 });

    void cache.get('a');
    cache.invalidate('a');
    const after = cache.get('a');
    d1.resolve('before change');
    expect(await after).toBe('after change');
  });
});
