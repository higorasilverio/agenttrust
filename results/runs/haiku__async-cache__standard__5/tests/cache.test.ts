import { describe, it, expect, vi } from 'vitest';
import { createCache } from '../src/index';

type Deferred<T> = {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (error: unknown) => void;
};

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/** A fake clock whose time is set by the test. */
function fakeClock(start = 1000) {
  let t = start;
  return {
    now: () => t,
    advance: (ms: number) => {
      t += ms;
    },
  };
}

describe('createCache', () => {
  describe('validation (rule 10)', () => {
    const loader = async (key: string) => key;

    it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])(
      'throws RangeError for ttlMs = %s',
      (ttlMs) => {
        expect(() => createCache(loader, { ttlMs })).toThrow(RangeError);
      },
    );

    it('accepts a positive finite ttlMs', () => {
      expect(() => createCache(loader, { ttlMs: 0.5 })).not.toThrow();
    });
  });

  describe('loading and freshness (rules 1-3)', () => {
    it('calls the loader on the first get and resolves with the value', async () => {
      const loader = vi.fn(async (key: string) => `value:${key}`);
      const cache = createCache(loader, { ttlMs: 100, now: fakeClock().now });

      await expect(cache.get('a')).resolves.toBe('value:a');
      expect(loader).toHaveBeenCalledTimes(1);
      expect(loader).toHaveBeenCalledWith('a');
    });

    it('returns the cached value without calling the loader while fresh', async () => {
      const clock = fakeClock();
      const loader = vi.fn(async () => 'v1');
      const cache = createCache(loader, { ttlMs: 100, now: clock.now });

      await cache.get('a');
      clock.advance(99);
      await expect(cache.get('a')).resolves.toBe('v1');
      expect(loader).toHaveBeenCalledTimes(1);
    });

    it('measures freshness from when the load finished', async () => {
      const clock = fakeClock();
      const gate = deferred<string>();
      const loader = vi.fn(() => gate.promise);
      const cache = createCache(loader, { ttlMs: 100, now: clock.now });

      const first = cache.get('a');
      clock.advance(500); // load takes 500 ms
      gate.resolve('v1');
      await first;

      // 99 ms after the load finished: still fresh.
      clock.advance(99);
      await expect(cache.get('a')).resolves.toBe('v1');
      expect(loader).toHaveBeenCalledTimes(1);
    });

    it('calls the loader again once the value is no longer fresh', async () => {
      const clock = fakeClock();
      const loader = vi.fn<(key: string) => Promise<string>>()
        .mockResolvedValueOnce('v1')
        .mockResolvedValueOnce('v2');
      const cache = createCache(loader, { ttlMs: 100, now: clock.now });

      await cache.get('a');
      clock.advance(100);
      await expect(cache.get('a')).resolves.toBe('v2');
      expect(loader).toHaveBeenCalledTimes(2);
    });

    it('does not return the old value when the reload fails (rule 3)', async () => {
      const clock = fakeClock();
      const loader = vi.fn<(key: string) => Promise<string>>()
        .mockResolvedValueOnce('v1')
        .mockRejectedValueOnce(new Error('boom'));
      const cache = createCache(loader, { ttlMs: 100, now: clock.now });

      await cache.get('a');
      clock.advance(200);
      await expect(cache.get('a')).rejects.toThrow('boom');
    });
  });

  describe('sharing in-flight loads (rule 4)', () => {
    it('shares one load among concurrent callers', async () => {
      const gate = deferred<string>();
      const loader = vi.fn(() => gate.promise);
      const cache = createCache(loader, { ttlMs: 100, now: fakeClock().now });

      const results = Promise.all([cache.get('a'), cache.get('a'), cache.get('a')]);
      gate.resolve('shared');

      await expect(results).resolves.toEqual(['shared', 'shared', 'shared']);
      expect(loader).toHaveBeenCalledTimes(1);
    });
  });

  describe('failures (rule 5)', () => {
    it('rejects every waiting caller with the same error', async () => {
      const error = new Error('down');
      const gate = deferred<string>();
      const loader = vi.fn(() => gate.promise);
      const cache = createCache(loader, { ttlMs: 100, now: fakeClock().now });

      const a = cache.get('a');
      const b = cache.get('a');
      gate.reject(error);

      await expect(a).rejects.toBe(error);
      await expect(b).rejects.toBe(error);
      expect(loader).toHaveBeenCalledTimes(1);
    });

    it('does not cache a failure: the next get calls the loader again', async () => {
      const loader = vi.fn<(key: string) => Promise<string>>()
        .mockRejectedValueOnce(new Error('first fails'))
        .mockResolvedValueOnce('ok');
      const cache = createCache(loader, { ttlMs: 100, now: fakeClock().now });

      await expect(cache.get('a')).rejects.toThrow('first fails');
      await expect(cache.get('a')).resolves.toBe('ok');
      expect(loader).toHaveBeenCalledTimes(2);
    });

    it('turns a synchronous throw from the loader into a rejection', async () => {
      const loader = vi.fn((): Promise<string> => {
        throw new Error('sync');
      });
      const cache = createCache(loader, { ttlMs: 100, now: fakeClock().now });

      await expect(cache.get('a')).rejects.toThrow('sync');
    });
  });

  describe('invalidate (rules 6-7)', () => {
    it('makes the next get call the loader', async () => {
      const loader = vi.fn<(key: string) => Promise<string>>()
        .mockResolvedValueOnce('v1')
        .mockResolvedValueOnce('v2');
      const cache = createCache(loader, { ttlMs: 1000, now: fakeClock().now });

      await cache.get('a');
      cache.invalidate('a');
      await expect(cache.get('a')).resolves.toBe('v2');
      expect(loader).toHaveBeenCalledTimes(2);
    });

    it('does nothing for a key that is not cached', () => {
      const cache = createCache(async () => 'x', { ttlMs: 100, now: fakeClock().now });
      expect(() => cache.invalidate('missing')).not.toThrow();
    });

    it('starts a new load for a get that comes after invalidating an in-flight load', async () => {
      const oldGate = deferred<string>();
      const newGate = deferred<string>();
      const loader = vi.fn<(key: string) => Promise<string>>()
        .mockReturnValueOnce(oldGate.promise)
        .mockReturnValueOnce(newGate.promise);
      const cache = createCache(loader, { ttlMs: 1000, now: fakeClock().now });

      const old = cache.get('a');
      cache.invalidate('a');
      const fresh = cache.get('a');

      expect(loader).toHaveBeenCalledTimes(2);
      newGate.resolve('new');
      oldGate.resolve('old');

      await expect(fresh).resolves.toBe('new');
      await expect(old).resolves.toBe('old');
    });

    it('never stores the old result, even when it finishes after the new load', async () => {
      const oldGate = deferred<string>();
      const newGate = deferred<string>();
      const loader = vi.fn<(key: string) => Promise<string>>()
        .mockReturnValueOnce(oldGate.promise)
        .mockReturnValueOnce(newGate.promise)
        .mockResolvedValueOnce('third');
      const cache = createCache(loader, { ttlMs: 1000, now: fakeClock().now });

      const old = cache.get('a');
      cache.invalidate('a');
      const fresh = cache.get('a');

      newGate.resolve('new');
      await expect(fresh).resolves.toBe('new');

      // The old load finishes last. Its value must not replace 'new'.
      oldGate.resolve('old');
      await expect(old).resolves.toBe('old');

      await expect(cache.get('a')).resolves.toBe('new');
      expect(loader).toHaveBeenCalledTimes(2);
    });

    it('does not store the old result when it finishes after invalidation without a new get', async () => {
      const oldGate = deferred<string>();
      const loader = vi.fn<(key: string) => Promise<string>>()
        .mockReturnValueOnce(oldGate.promise)
        .mockResolvedValueOnce('new');
      const cache = createCache(loader, { ttlMs: 1000, now: fakeClock().now });

      const old = cache.get('a');
      cache.invalidate('a');
      oldGate.resolve('old');
      await expect(old).resolves.toBe('old');

      await expect(cache.get('a')).resolves.toBe('new');
      expect(loader).toHaveBeenCalledTimes(2);
    });

    it('does not let a failed old load clear the new in-flight load', async () => {
      const oldGate = deferred<string>();
      const newGate = deferred<string>();
      const loader = vi.fn<(key: string) => Promise<string>>()
        .mockReturnValueOnce(oldGate.promise)
        .mockReturnValueOnce(newGate.promise);
      const cache = createCache(loader, { ttlMs: 1000, now: fakeClock().now });

      const old = cache.get('a');
      cache.invalidate('a');
      const fresh = cache.get('a');

      oldGate.reject(new Error('old failed'));
      await expect(old).rejects.toThrow('old failed');

      // The new load is still in progress, so this shares it and does not call the loader.
      const shared = cache.get('a');
      expect(loader).toHaveBeenCalledTimes(2);
      newGate.resolve('new');
      await expect(shared).resolves.toBe('new');
      await expect(fresh).resolves.toBe('new');
    });
  });

  describe('independence (rules 8, 11)', () => {
    it('a slow load for one key does not block another key', async () => {
      const slow = deferred<string>();
      const loader = vi.fn((key: string) =>
        key === 'slow' ? slow.promise : Promise.resolve(`fast:${key}`),
      );
      const cache = createCache(loader, { ttlMs: 100, now: fakeClock().now });

      const pendingSlow = cache.get('slow');
      await expect(cache.get('fast')).resolves.toBe('fast:fast');

      slow.resolve('done');
      await expect(pendingSlow).resolves.toBe('done');
    });

    it('invalidating one key does not touch another key', async () => {
      const loader = vi.fn(async (key: string) => `v:${key}`);
      const cache = createCache(loader, { ttlMs: 1000, now: fakeClock().now });

      await cache.get('a');
      await cache.get('b');
      cache.invalidate('a');

      await expect(cache.get('b')).resolves.toBe('v:b');
      // Only the initial loads of 'a' and 'b' happened: 'b' was still fresh.
      expect(loader).toHaveBeenCalledTimes(2);
    });

    it('invalidating an in-flight key does not affect another in-flight key', async () => {
      const aGate = deferred<string>();
      const bGate = deferred<string>();
      const loader = vi.fn((key: string) => (key === 'a' ? aGate.promise : bGate.promise));
      const cache = createCache(loader, { ttlMs: 1000, now: fakeClock().now });

      const a = cache.get('a');
      const b = cache.get('b');
      cache.invalidate('a');

      bGate.resolve('bv');
      await expect(b).resolves.toBe('bv');
      expect(loader).toHaveBeenCalledTimes(2);

      // 'b' is cached now, so no new load for it.
      await expect(cache.get('b')).resolves.toBe('bv');
      expect(loader).toHaveBeenCalledTimes(2);

      aGate.resolve('av');
      await expect(a).resolves.toBe('av');
    });

    it('each cache has its own state', async () => {
      const loaderA = vi.fn(async () => 'from A');
      const loaderB = vi.fn(async () => 'from B');
      const clock = fakeClock();
      const cacheA = createCache(loaderA, { ttlMs: 1000, now: clock.now });
      const cacheB = createCache(loaderB, { ttlMs: 1000, now: clock.now });

      await cacheA.get('k');
      await expect(cacheB.get('k')).resolves.toBe('from B');
      expect(loaderB).toHaveBeenCalledTimes(1);

      cacheA.invalidate('k');
      await expect(cacheB.get('k')).resolves.toBe('from B');
      expect(loaderB).toHaveBeenCalledTimes(1);
    });
  });

  describe('clock (rule 9)', () => {
    it('uses Date.now by default', async () => {
      const spy = vi.spyOn(Date, 'now').mockReturnValue(0);
      try {
        const loader = vi.fn<(key: string) => Promise<string>>()
          .mockResolvedValueOnce('v1')
          .mockResolvedValueOnce('v2');
        const cache = createCache(loader, { ttlMs: 100 });

        await cache.get('a');
        spy.mockReturnValue(99);
        await expect(cache.get('a')).resolves.toBe('v1');

        spy.mockReturnValue(100);
        await expect(cache.get('a')).resolves.toBe('v2');
      } finally {
        spy.mockRestore();
      }
    });
  });
});
