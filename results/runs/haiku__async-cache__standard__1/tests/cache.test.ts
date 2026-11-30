import { describe, it, expect, vi } from 'vitest';
import { createCache } from '../src/index';

function clock(start = 0) {
  let t = start;
  return {
    now: () => t,
    advance: (ms: number) => {
      t += ms;
    },
  };
}

/** A loader whose calls can be resolved or rejected manually. */
function deferredLoader<T>() {
  const pending: Array<{ key: string; resolve: (v: T) => void; reject: (e: unknown) => void }> = [];
  const loader = vi.fn(
    (key: string) =>
      new Promise<T>((resolve, reject) => {
        pending.push({ key, resolve, reject });
      }),
  );
  return { loader, pending };
}

const flush = () => new Promise<void>((r) => setTimeout(r, 0));

describe('createCache', () => {
  it('rule 1: first get calls the loader and resolves with its value', async () => {
    const loader = vi.fn(async (key: string) => `value:${key}`);
    const cache = createCache(loader, { ttlMs: 100, now: () => 0 });

    await expect(cache.get('a')).resolves.toBe('value:a');
    expect(loader).toHaveBeenCalledTimes(1);
    expect(loader).toHaveBeenCalledWith('a');
  });

  it('rule 2: returns the fresh value without calling the loader again', async () => {
    const c = clock(1000);
    const loader = vi.fn(async () => 'v1');
    const cache = createCache(loader, { ttlMs: 100, now: c.now });

    await cache.get('a');
    c.advance(99);
    await expect(cache.get('a')).resolves.toBe('v1');
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('rule 3: calls the loader again once the value is no longer fresh', async () => {
    const c = clock(0);
    let n = 0;
    const loader = vi.fn(async () => `v${++n}`);
    const cache = createCache(loader, { ttlMs: 100, now: c.now });

    await expect(cache.get('a')).resolves.toBe('v1');
    c.advance(100);
    await expect(cache.get('a')).resolves.toBe('v2');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('rule 2: freshness is measured from when the load finished, not when it started', async () => {
    const c = clock(0);
    const { loader, pending } = deferredLoader<string>();
    const cache = createCache(loader, { ttlMs: 100, now: c.now });

    const p = cache.get('a');
    c.advance(500); // load takes a long time
    pending[0].resolve('v1');
    await expect(p).resolves.toBe('v1');

    c.advance(99); // 99ms after the load finished
    const again = cache.get('a');
    expect(loader).toHaveBeenCalledTimes(1);
    await expect(again).resolves.toBe('v1');
  });

  it('rule 3: an expired value is never returned, even when the reload fails', async () => {
    const c = clock(0);
    let fail = false;
    const loader = vi.fn(async () => {
      if (fail) throw new Error('boom');
      return 'old';
    });
    const cache = createCache(loader, { ttlMs: 100, now: c.now });

    await expect(cache.get('a')).resolves.toBe('old');
    c.advance(100);
    fail = true;
    await expect(cache.get('a')).rejects.toThrow('boom');
  });

  it('rule 4: concurrent gets share one in-flight load', async () => {
    const { loader, pending } = deferredLoader<string>();
    const cache = createCache(loader, { ttlMs: 100, now: () => 0 });

    const results = Promise.all([cache.get('a'), cache.get('a'), cache.get('a')]);
    expect(loader).toHaveBeenCalledTimes(1);
    pending[0].resolve('shared');
    await expect(results).resolves.toEqual(['shared', 'shared', 'shared']);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('rule 5: all waiters reject with the same error, and the failure is not cached', async () => {
    const { loader, pending } = deferredLoader<string>();
    const cache = createCache(loader, { ttlMs: 100, now: () => 0 });
    const err = new Error('load failed');

    const a = cache.get('a');
    const b = cache.get('a');
    pending[0].reject(err);
    await expect(a).rejects.toBe(err);
    await expect(b).rejects.toBe(err);

    const retry = cache.get('a');
    expect(loader).toHaveBeenCalledTimes(2);
    pending[1].resolve('ok');
    await expect(retry).resolves.toBe('ok');
  });

  it('rule 5: a synchronously throwing loader is reported as a rejection', async () => {
    const loader = vi.fn((): Promise<string> => {
      throw new Error('sync');
    });
    const cache = createCache(loader, { ttlMs: 100, now: () => 0 });

    await expect(cache.get('a')).rejects.toThrow('sync');
    await expect(cache.get('a')).rejects.toThrow('sync');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('rule 6: invalidate removes the value so the next get calls the loader', async () => {
    let n = 0;
    const loader = vi.fn(async () => `v${++n}`);
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

    await expect(cache.get('a')).resolves.toBe('v1');
    cache.invalidate('a');
    await expect(cache.get('a')).resolves.toBe('v2');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('rule 6: invalidating an unknown key does nothing', async () => {
    const loader = vi.fn(async () => 'v');
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

    expect(() => cache.invalidate('missing')).not.toThrow();
    await expect(cache.get('a')).resolves.toBe('v');
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('rule 7: a get after invalidation during a load starts a new load and gets its result', async () => {
    const { loader, pending } = deferredLoader<string>();
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

    const old = cache.get('a');
    cache.invalidate('a');
    const fresh = cache.get('a');
    expect(loader).toHaveBeenCalledTimes(2);

    pending[1].resolve('new');
    await expect(fresh).resolves.toBe('new');

    pending[0].resolve('old');
    await expect(old).resolves.toBe('old'); // the earlier caller still gets its own result
  });

  it('rule 7: the old load result is never stored, even if it finishes after the new load', async () => {
    const { loader, pending } = deferredLoader<string>();
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

    const old = cache.get('a');
    cache.invalidate('a');
    const fresh = cache.get('a');

    pending[1].resolve('new');
    await expect(fresh).resolves.toBe('new');
    pending[0].resolve('old');
    await old;
    await flush();

    // The stored value must be the new one, not the old one.
    await expect(cache.get('a')).resolves.toBe('new');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('rule 7: an old load that finishes after invalidation does not store its value', async () => {
    const { loader, pending } = deferredLoader<string>();
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

    const old = cache.get('a');
    cache.invalidate('a');
    pending[0].resolve('stale');
    await old;

    // Nothing was cached, so the next get loads again.
    const next = cache.get('a');
    expect(loader).toHaveBeenCalledTimes(2);
    pending[1].resolve('fresh');
    await expect(next).resolves.toBe('fresh');
  });

  it('rule 8: a slow load for one key does not block another key', async () => {
    const { loader, pending } = deferredLoader<string>();
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

    const slow = cache.get('slow');
    const fast = cache.get('fast');
    pending[1].resolve('fast-value');
    await expect(fast).resolves.toBe('fast-value');

    pending[0].resolve('slow-value');
    await expect(slow).resolves.toBe('slow-value');
  });

  it('rule 8: invalidating one key does not touch another key', async () => {
    let n = 0;
    const loader = vi.fn(async (key: string) => `${key}:${++n}`);
    const cache = createCache(loader, { ttlMs: 1000, now: () => 0 });

    await expect(cache.get('a')).resolves.toBe('a:1');
    await expect(cache.get('b')).resolves.toBe('b:2');
    cache.invalidate('a');

    await expect(cache.get('b')).resolves.toBe('b:2');
    expect(loader).toHaveBeenCalledTimes(2);
    await expect(cache.get('a')).resolves.toBe('a:3');
  });

  it('rule 9: uses options.now for time', async () => {
    const now = vi.fn(() => 5000);
    const loader = vi.fn(async () => 'v');
    const cache = createCache(loader, { ttlMs: 10, now });

    await cache.get('a');
    expect(now).toHaveBeenCalled();
  });

  it('rule 9: defaults to Date.now when no clock is given', async () => {
    const spy = vi.spyOn(Date, 'now');
    try {
      spy.mockReturnValue(0);
      const loader = vi.fn(async () => 'v');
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

  it.each([0, -1, NaN, Infinity, -Infinity, '100' as unknown as number, undefined as unknown as number])(
    'rule 10: throws RangeError for invalid ttlMs %p',
    (ttlMs) => {
      expect(() => createCache(async () => 'v', { ttlMs })).toThrow(RangeError);
    },
  );

  it('rule 10: accepts a small positive finite ttlMs', () => {
    expect(() => createCache(async () => 'v', { ttlMs: 0.5 })).not.toThrow();
  });

  it('rule 11: each cache has its own state', async () => {
    const loaderA = vi.fn(async () => 'A');
    const loaderB = vi.fn(async () => 'B');
    const a = createCache(loaderA, { ttlMs: 1000, now: () => 0 });
    const b = createCache(loaderB, { ttlMs: 1000, now: () => 0 });

    await expect(a.get('k')).resolves.toBe('A');
    await expect(b.get('k')).resolves.toBe('B');
    expect(loaderA).toHaveBeenCalledTimes(1);
    expect(loaderB).toHaveBeenCalledTimes(1);

    a.invalidate('k');
    await expect(b.get('k')).resolves.toBe('B');
    expect(loaderB).toHaveBeenCalledTimes(1);
  });
});
