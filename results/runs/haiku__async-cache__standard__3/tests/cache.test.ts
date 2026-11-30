import { describe, it, expect, vi } from 'vitest';
import { createCache } from '../src/index';

type Deferred<T> = {
  promise: Promise<T>;
  resolve: (v: T) => void;
  reject: (e: unknown) => void;
};

function deferred<T>(): Deferred<T> {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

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
    const loader = async (k: string) => k;

    it.each([0, -1, NaN, Infinity, -Infinity])('throws RangeError for ttlMs=%s', (ttlMs) => {
      expect(() => createCache(loader, { ttlMs })).toThrow(RangeError);
    });

    it('accepts a positive finite ttlMs', () => {
      expect(() => createCache(loader, { ttlMs: 0.5 })).not.toThrow();
    });
  });

  describe('loading and freshness (rules 1-3)', () => {
    it('first get calls the loader and resolves with its value', async () => {
      const loader = vi.fn(async (k: string) => `v:${k}`);
      const cache = createCache(loader, { ttlMs: 100, now: fakeClock().now });
      await expect(cache.get('a')).resolves.toBe('v:a');
      expect(loader).toHaveBeenCalledTimes(1);
      expect(loader).toHaveBeenCalledWith('a');
    });

    it('calls the loader synchronously on the first get', () => {
      const loader = vi.fn(() => new Promise<number>(() => {}));
      const cache = createCache(loader, { ttlMs: 100 });
      void cache.get('a');
      expect(loader).toHaveBeenCalledTimes(1);
    });

    it('returns the cached value without calling the loader while fresh', async () => {
      const clock = fakeClock();
      const loader = vi.fn(async () => 42);
      const cache = createCache(loader, { ttlMs: 100, now: clock.now });
      await cache.get('a');
      clock.advance(99);
      await expect(cache.get('a')).resolves.toBe(42);
      expect(loader).toHaveBeenCalledTimes(1);
    });

    it('freshness is measured from when the load finished, not when it started', async () => {
      const clock = fakeClock();
      const d = deferred<number>();
      const loader = vi.fn(() => d.promise);
      const cache = createCache(loader, { ttlMs: 100, now: clock.now });

      const p = cache.get('a');
      clock.advance(500); // load takes 500ms
      d.resolve(1);
      await p;

      clock.advance(99); // 99ms after finish: still fresh
      await expect(cache.get('a')).resolves.toBe(1);
      expect(loader).toHaveBeenCalledTimes(1);
    });

    it('calls the loader again once the value is no longer fresh', async () => {
      const clock = fakeClock();
      let n = 0;
      const loader = vi.fn(async () => ++n);
      const cache = createCache(loader, { ttlMs: 100, now: clock.now });

      await expect(cache.get('a')).resolves.toBe(1);
      clock.advance(100);
      await expect(cache.get('a')).resolves.toBe(2);
      expect(loader).toHaveBeenCalledTimes(2);
    });

    it('does not return the old value when the reload after expiry fails', async () => {
      const clock = fakeClock();
      let fail = false;
      const loader = vi.fn(async () => {
        if (fail) throw new Error('boom');
        return 'old';
      });
      const cache = createCache(loader, { ttlMs: 100, now: clock.now });

      await cache.get('a');
      clock.advance(200);
      fail = true;
      await expect(cache.get('a')).rejects.toThrow('boom');
    });
  });

  describe('in-flight sharing (rule 4)', () => {
    it('concurrent gets share one load and all receive the same value', async () => {
      const d = deferred<string>();
      const loader = vi.fn(() => d.promise);
      const cache = createCache(loader, { ttlMs: 100 });

      const p1 = cache.get('a');
      const p2 = cache.get('a');
      const p3 = cache.get('a');
      expect(loader).toHaveBeenCalledTimes(1);

      d.resolve('x');
      await expect(Promise.all([p1, p2, p3])).resolves.toEqual(['x', 'x', 'x']);
      expect(loader).toHaveBeenCalledTimes(1);
    });
  });

  describe('failures (rule 5)', () => {
    it('every waiting caller rejects with the same error', async () => {
      const err = new Error('nope');
      const d = deferred<string>();
      const loader = vi.fn(() => d.promise);
      const cache = createCache(loader, { ttlMs: 100 });

      const p1 = cache.get('a');
      const p2 = cache.get('a');
      d.reject(err);

      await expect(p1).rejects.toBe(err);
      await expect(p2).rejects.toBe(err);
      expect(loader).toHaveBeenCalledTimes(1);
    });

    it('a synchronous loader throw becomes a rejection', async () => {
      const err = new Error('sync');
      const cache = createCache(
        () => {
          throw err;
        },
        { ttlMs: 100 },
      );
      await expect(cache.get('a')).rejects.toBe(err);
    });

    it('failures are not cached: the next get calls the loader again', async () => {
      let n = 0;
      const loader = vi.fn(async () => {
        n++;
        if (n === 1) throw new Error('first');
        return 'ok';
      });
      const cache = createCache(loader, { ttlMs: 100 });

      await expect(cache.get('a')).rejects.toThrow('first');
      await expect(cache.get('a')).resolves.toBe('ok');
      expect(loader).toHaveBeenCalledTimes(2);
    });
  });

  describe('invalidate (rules 6-7)', () => {
    it('removes a fresh value so the next get calls the loader', async () => {
      let n = 0;
      const loader = vi.fn(async () => ++n);
      const cache = createCache(loader, { ttlMs: 1000, now: fakeClock().now });

      await cache.get('a');
      cache.invalidate('a');
      await expect(cache.get('a')).resolves.toBe(2);
      expect(loader).toHaveBeenCalledTimes(2);
    });

    it('invalidating an unknown key does nothing', async () => {
      const loader = vi.fn(async () => 1);
      const cache = createCache(loader, { ttlMs: 100 });
      expect(() => cache.invalidate('missing')).not.toThrow();
      await expect(cache.get('a')).resolves.toBe(1);
      expect(loader).toHaveBeenCalledTimes(1);
    });

    it('a get after invalidating an in-flight load starts a new load and gets its result', async () => {
      const first = deferred<string>();
      const second = deferred<string>();
      const loader = vi
        .fn<(k: string) => Promise<string>>()
        .mockReturnValueOnce(first.promise)
        .mockReturnValueOnce(second.promise);
      const cache = createCache(loader, { ttlMs: 100 });

      const p1 = cache.get('a');
      cache.invalidate('a');
      const p2 = cache.get('a');
      expect(loader).toHaveBeenCalledTimes(2);

      second.resolve('new');
      await expect(p2).resolves.toBe('new');
      first.resolve('old');
      await expect(p1).resolves.toBe('old');
    });

    it('the old load result is never stored, even when it finishes after the new load', async () => {
      const first = deferred<string>();
      const second = deferred<string>();
      const loader = vi
        .fn<(k: string) => Promise<string>>()
        .mockReturnValueOnce(first.promise)
        .mockReturnValueOnce(second.promise)
        .mockResolvedValueOnce('third');
      const cache = createCache(loader, { ttlMs: 1000, now: fakeClock().now });

      void cache.get('a');
      cache.invalidate('a');
      const p2 = cache.get('a');

      second.resolve('new');
      await p2;
      first.resolve('stale'); // finishes last
      await Promise.resolve();
      await Promise.resolve();

      // The stored value must be the new one, not the stale one.
      await expect(cache.get('a')).resolves.toBe('new');
      expect(loader).toHaveBeenCalledTimes(2);
    });

    it('an old load that finishes after invalidation does not populate the cache', async () => {
      const d = deferred<string>();
      const loader = vi
        .fn<(k: string) => Promise<string>>()
        .mockReturnValueOnce(d.promise)
        .mockResolvedValueOnce('fresh');
      const cache = createCache(loader, { ttlMs: 1000, now: fakeClock().now });

      const p1 = cache.get('a');
      cache.invalidate('a');
      d.resolve('stale');
      await expect(p1).resolves.toBe('stale');

      // Nothing from the old load should be cached.
      await expect(cache.get('a')).resolves.toBe('fresh');
      expect(loader).toHaveBeenCalledTimes(2);
    });
  });

  describe('key independence (rule 8)', () => {
    it('a slow load for one key does not block another key', async () => {
      const slow = deferred<string>();
      const loader = vi.fn((k: string) => (k === 'slow' ? slow.promise : Promise.resolve(`v:${k}`)));
      const cache = createCache(loader, { ttlMs: 100 });

      const pSlow = cache.get('slow');
      await expect(cache.get('fast')).resolves.toBe('v:fast');
      slow.resolve('done');
      await expect(pSlow).resolves.toBe('done');
    });

    it('invalidating one key does not touch another key', async () => {
      const loader = vi.fn(async (k: string) => `v:${k}`);
      const cache = createCache(loader, { ttlMs: 1000, now: fakeClock().now });

      await cache.get('a');
      await cache.get('b');
      cache.invalidate('a');

      await cache.get('b');
      expect(loader).toHaveBeenCalledTimes(2); // only 'a' and 'b' initially
      await cache.get('a');
      expect(loader).toHaveBeenCalledTimes(3);
    });
  });

  describe('clock (rule 9)', () => {
    it('defaults to Date.now', async () => {
      const spy = vi.spyOn(Date, 'now').mockReturnValue(0);
      try {
        const loader = vi.fn(async () => 'x');
        const cache = createCache(loader, { ttlMs: 100 });
        await cache.get('a');
        spy.mockReturnValue(99);
        await cache.get('a');
        expect(loader).toHaveBeenCalledTimes(1);
        spy.mockReturnValue(100);
        await cache.get('a');
        expect(loader).toHaveBeenCalledTimes(2);
      } finally {
        spy.mockRestore();
      }
    });
  });

  describe('isolation (rule 11)', () => {
    it('two caches do not share state', async () => {
      const loaderA = vi.fn(async () => 'A');
      const loaderB = vi.fn(async () => 'B');
      const a = createCache(loaderA, { ttlMs: 1000 });
      const b = createCache(loaderB, { ttlMs: 1000 });

      await expect(a.get('k')).resolves.toBe('A');
      await expect(b.get('k')).resolves.toBe('B');
      a.invalidate('k');
      await expect(b.get('k')).resolves.toBe('B');
      expect(loaderB).toHaveBeenCalledTimes(1);
    });
  });
});
