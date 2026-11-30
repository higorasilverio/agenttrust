import { describe, it, expect, vi } from 'vitest';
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

/** Lets pending promise callbacks run. */
const flush = () => new Promise<void>((r) => setTimeout(r, 0));

describe('createCache', () => {
  describe('validation (rule 10)', () => {
    it.each([0, -1, NaN, Infinity, -Infinity])('throws RangeError for ttlMs=%s', (ttlMs) => {
      expect(() => createCache(async (k: string) => k, { ttlMs })).toThrow(RangeError);
    });

    it('accepts a positive finite ttlMs', () => {
      expect(() => createCache(async (k: string) => k, { ttlMs: 0.5 })).not.toThrow();
    });
  });

  describe('loading and freshness (rules 1, 2, 3)', () => {
    it('first get calls the loader and resolves with its value', async () => {
      const loader = vi.fn(async (k: string) => `v:${k}`);
      const cache = createCache(loader, { ttlMs: 100, now: () => 0 });

      await expect(cache.get('a')).resolves.toBe('v:a');
      expect(loader).toHaveBeenCalledTimes(1);
      expect(loader).toHaveBeenCalledWith('a');
    });

    it('returns the fresh value without calling the loader again', async () => {
      const clock = fakeClock();
      const loader = vi.fn(async () => 'x');
      const cache = createCache(loader, { ttlMs: 100, now: clock.now });

      await cache.get('a');
      clock.advance(99);
      await expect(cache.get('a')).resolves.toBe('x');
      expect(loader).toHaveBeenCalledTimes(1);
    });

    it('reloads once the value is no longer fresh', async () => {
      const clock = fakeClock();
      let n = 0;
      const loader = vi.fn(async () => `load${++n}`);
      const cache = createCache(loader, { ttlMs: 100, now: clock.now });

      await expect(cache.get('a')).resolves.toBe('load1');
      clock.advance(100);
      await expect(cache.get('a')).resolves.toBe('load2');
      expect(loader).toHaveBeenCalledTimes(2);
    });

    it('measures freshness from when the load finished, not when it started', async () => {
      const clock = fakeClock();
      const d = deferred<string>();
      const loader = vi.fn(() => d.promise);
      const cache = createCache(loader, { ttlMs: 100, now: clock.now });

      const p = cache.get('a');
      clock.advance(500); // load takes a long time
      d.resolve('done');
      await p;

      clock.advance(99);
      await expect(cache.get('a')).resolves.toBe('done');
      expect(loader).toHaveBeenCalledTimes(1);
    });

    it('never returns an expired old value when the reload fails (rule 3)', async () => {
      const clock = fakeClock();
      let calls = 0;
      const loader = vi.fn(async () => {
        calls++;
        if (calls === 1) return 'old';
        throw new Error('boom');
      });
      const cache = createCache(loader, { ttlMs: 100, now: clock.now });

      await cache.get('a');
      clock.advance(100);
      await expect(cache.get('a')).rejects.toThrow('boom');
    });
  });

  describe('sharing in-flight loads (rule 4)', () => {
    it('concurrent gets share one loader call and get the same value', async () => {
      const d = deferred<number>();
      const loader = vi.fn(() => d.promise);
      const cache = createCache(loader, { ttlMs: 100, now: () => 0 });

      const p1 = cache.get('a');
      const p2 = cache.get('a');
      const p3 = cache.get('a');
      expect(loader).toHaveBeenCalledTimes(1);

      d.resolve(42);
      await expect(Promise.all([p1, p2, p3])).resolves.toEqual([42, 42, 42]);
      expect(loader).toHaveBeenCalledTimes(1);
    });
  });

  describe('failures (rule 5)', () => {
    it('all waiting callers reject with the same error', async () => {
      const err = new Error('down');
      const d = deferred<string>();
      const loader = vi.fn(() => d.promise);
      const cache = createCache(loader, { ttlMs: 100, now: () => 0 });

      const p1 = cache.get('a');
      const p2 = cache.get('a');
      d.reject(err);

      await expect(p1).rejects.toBe(err);
      await expect(p2).rejects.toBe(err);
      expect(loader).toHaveBeenCalledTimes(1);
    });

    it('does not cache a failure: next get calls the loader again', async () => {
      let calls = 0;
      const loader = vi.fn(async () => {
        calls++;
        if (calls === 1) throw new Error('first fails');
        return 'ok';
      });
      const cache = createCache(loader, { ttlMs: 100, now: () => 0 });

      await expect(cache.get('a')).rejects.toThrow('first fails');
      await expect(cache.get('a')).resolves.toBe('ok');
      expect(loader).toHaveBeenCalledTimes(2);
    });

    it('a synchronously throwing loader rejects instead of throwing from get', async () => {
      const err = new Error('sync');
      const cache = createCache(
        (() => {
          throw err;
        }) as unknown as (k: string) => Promise<string>,
        { ttlMs: 100, now: () => 0 },
      );

      await expect(cache.get('a')).rejects.toBe(err);
    });
  });

  describe('invalidate (rules 6, 7)', () => {
    it('invalidate removes the value so the next get reloads', async () => {
      let n = 0;
      const loader = vi.fn(async () => `load${++n}`);
      const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

      await expect(cache.get('a')).resolves.toBe('load1');
      cache.invalidate('a');
      await expect(cache.get('a')).resolves.toBe('load2');
      expect(loader).toHaveBeenCalledTimes(2);
    });

    it('invalidating a key that is not cached does nothing', async () => {
      const loader = vi.fn(async () => 'x');
      const cache = createCache(loader, { ttlMs: 100, now: () => 0 });

      expect(() => cache.invalidate('missing')).not.toThrow();
      await expect(cache.get('a')).resolves.toBe('x');
      expect(loader).toHaveBeenCalledTimes(1);
    });

    it('get after invalidation during a load starts a new load and gets its result', async () => {
      const first = deferred<string>();
      const second = deferred<string>();
      const loader = vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
      const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

      const oldP = cache.get('a');
      cache.invalidate('a');
      const newP = cache.get('a');
      expect(loader).toHaveBeenCalledTimes(2);

      second.resolve('new');
      await expect(newP).resolves.toBe('new');

      first.resolve('old');
      await expect(oldP).resolves.toBe('old');
    });

    it('the old load result is never stored, even if it finishes after the new load', async () => {
      const first = deferred<string>();
      const second = deferred<string>();
      const loader = vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
      const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

      const oldP = cache.get('a');
      cache.invalidate('a');
      const newP = cache.get('a');

      second.resolve('new');
      await newP;
      first.resolve('old'); // finishes last
      await oldP;
      await flush();

      await expect(cache.get('a')).resolves.toBe('new');
      expect(loader).toHaveBeenCalledTimes(2);
    });

    it('old load finishing after invalidation does not store its value', async () => {
      const first = deferred<string>();
      const loader = vi.fn().mockReturnValueOnce(first.promise).mockResolvedValueOnce('fresh');
      const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

      const oldP = cache.get('a');
      cache.invalidate('a');
      first.resolve('stale');
      await oldP;
      await flush();

      await expect(cache.get('a')).resolves.toBe('fresh');
      expect(loader).toHaveBeenCalledTimes(2);
    });

    it('old load failing after invalidation does not clear the new load', async () => {
      const first = deferred<string>();
      const second = deferred<string>();
      const loader = vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
      const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

      const oldP = cache.get('a');
      cache.invalidate('a');
      const newP = cache.get('a');

      first.reject(new Error('old failed'));
      await expect(oldP).rejects.toThrow('old failed');

      // The new load is still in progress: a get should share it.
      const sharing = cache.get('a');
      expect(loader).toHaveBeenCalledTimes(2);

      second.resolve('new');
      await expect(newP).resolves.toBe('new');
      await expect(sharing).resolves.toBe('new');
    });
  });

  describe('key independence (rule 8)', () => {
    it('a slow load for one key does not block another key', async () => {
      const slow = deferred<string>();
      const loader = vi.fn((key: string) => (key === 'slow' ? slow.promise : Promise.resolve(`v:${key}`)));
      const cache = createCache(loader, { ttlMs: 100, now: () => 0 });

      const slowP = cache.get('slow');
      await expect(cache.get('fast')).resolves.toBe('v:fast');

      slow.resolve('done');
      await expect(slowP).resolves.toBe('done');
    });

    it('invalidating one key does not touch another key', async () => {
      const loader = vi.fn(async (key: string) => `v:${key}:${Math.random()}`);
      const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

      const b1 = await cache.get('b');
      await cache.get('a');
      cache.invalidate('a');

      await expect(cache.get('b')).resolves.toBe(b1);
      expect(loader).toHaveBeenCalledTimes(2);
    });
  });

  describe('clock (rule 9)', () => {
    it('uses Date.now by default', async () => {
      const spy = vi.spyOn(Date, 'now').mockReturnValue(1_000);
      try {
        const loader = vi.fn(async () => 'x');
        const cache = createCache(loader, { ttlMs: 100 });

        await cache.get('a'); // loaded at 1000, fresh until 1100
        spy.mockReturnValue(1_099);
        await cache.get('a');
        expect(loader).toHaveBeenCalledTimes(1);

        spy.mockReturnValue(1_100);
        await cache.get('a');
        expect(loader).toHaveBeenCalledTimes(2);
      } finally {
        spy.mockRestore();
      }
    });
  });

  describe('isolation (rule 11)', () => {
    it('each cache has its own state', async () => {
      const loaderA = vi.fn(async () => 'A');
      const loaderB = vi.fn(async () => 'B');
      const a = createCache(loaderA, { ttlMs: 1000, now: () => 0 });
      const b = createCache(loaderB, { ttlMs: 1000, now: () => 0 });

      await a.get('k');
      await expect(b.get('k')).resolves.toBe('B');
      expect(loaderB).toHaveBeenCalledTimes(1);

      b.invalidate('k');
      await expect(a.get('k')).resolves.toBe('A');
      expect(loaderA).toHaveBeenCalledTimes(1);
    });
  });
});
