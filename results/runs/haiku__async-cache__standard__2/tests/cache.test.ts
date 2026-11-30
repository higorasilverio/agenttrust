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

describe('createCache', () => {
  it('rule 1: first get calls the loader and resolves with its value', async () => {
    const loader = vi.fn(async (key: string) => `v:${key}`);
    const c = createCache(loader, { ttlMs: 100, now: clock().now });
    await expect(c.get('a')).resolves.toBe('v:a');
    expect(loader).toHaveBeenCalledTimes(1);
    expect(loader).toHaveBeenCalledWith('a');
  });

  it('rule 2: returns the fresh value without calling the loader', async () => {
    const t = clock();
    const loader = vi.fn(async () => 'x');
    const c = createCache(loader, { ttlMs: 100, now: t.now });
    await c.get('a');
    t.advance(99);
    await expect(c.get('a')).resolves.toBe('x');
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('rule 2: freshness is measured from when the load finished', async () => {
    const t = clock();
    const d = deferred<string>();
    const loader = vi.fn(() => d.promise);
    const c = createCache(loader, { ttlMs: 100, now: t.now });
    const first = c.get('a');
    t.advance(500); // load takes 500ms
    d.resolve('x');
    await first;
    t.advance(99); // 99ms after the load finished
    await c.get('a');
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('rule 3: reloads once the value is no longer fresh', async () => {
    const t = clock();
    const loader = vi.fn<(key: string) => Promise<number>>()
      .mockResolvedValueOnce(1)
      .mockResolvedValueOnce(2);
    const c = createCache(loader, { ttlMs: 100, now: t.now });
    await expect(c.get('a')).resolves.toBe(1);
    t.advance(100);
    await expect(c.get('a')).resolves.toBe(2);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('rule 3: an expired value is never returned when the reload fails', async () => {
    const t = clock();
    const loader = vi.fn<(key: string) => Promise<string>>()
      .mockResolvedValueOnce('old')
      .mockRejectedValueOnce(new Error('boom'));
    const c = createCache(loader, { ttlMs: 100, now: t.now });
    await c.get('a');
    t.advance(1000);
    await expect(c.get('a')).rejects.toThrow('boom');
  });

  it('rule 4: concurrent gets share one load', async () => {
    const d = deferred<string>();
    const loader = vi.fn(() => d.promise);
    const c = createCache(loader, { ttlMs: 100, now: clock().now });
    const results = Promise.all([c.get('a'), c.get('a'), c.get('a')]);
    d.resolve('shared');
    await expect(results).resolves.toEqual(['shared', 'shared', 'shared']);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('rule 5: all waiters reject with the same error', async () => {
    const err = new Error('fail');
    const d = deferred<string>();
    const loader = vi.fn(() => d.promise);
    const c = createCache(loader, { ttlMs: 100, now: clock().now });
    const a = c.get('a');
    const b = c.get('a');
    d.reject(err);
    await expect(a).rejects.toBe(err);
    await expect(b).rejects.toBe(err);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('rule 5: a failure is not cached; the next get calls the loader again', async () => {
    const loader = vi.fn<(key: string) => Promise<string>>()
      .mockRejectedValueOnce(new Error('fail'))
      .mockResolvedValueOnce('ok');
    const c = createCache(loader, { ttlMs: 100, now: clock().now });
    await expect(c.get('a')).rejects.toThrow('fail');
    await expect(c.get('a')).resolves.toBe('ok');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('rule 5: a synchronously throwing loader rejects instead of throwing', async () => {
    const loader = vi.fn((): Promise<string> => {
      throw new Error('sync');
    });
    const c = createCache(loader, { ttlMs: 100, now: clock().now });
    await expect(c.get('a')).rejects.toThrow('sync');
  });

  it('rule 6: invalidate removes the value so the next get reloads', async () => {
    const loader = vi.fn<(key: string) => Promise<number>>()
      .mockResolvedValueOnce(1)
      .mockResolvedValueOnce(2);
    const c = createCache(loader, { ttlMs: 100, now: clock().now });
    await c.get('a');
    c.invalidate('a');
    await expect(c.get('a')).resolves.toBe(2);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('rule 6: invalidating a missing key does nothing', async () => {
    const loader = vi.fn(async () => 'x');
    const c = createCache(loader, { ttlMs: 100, now: clock().now });
    expect(() => c.invalidate('nope')).not.toThrow();
    await expect(c.get('a')).resolves.toBe('x');
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('rule 7: a get after invalidation during a load starts a new load', async () => {
    const d1 = deferred<string>();
    const d2 = deferred<string>();
    const loader = vi.fn()
      .mockReturnValueOnce(d1.promise)
      .mockReturnValueOnce(d2.promise);
    const c = createCache(loader, { ttlMs: 100, now: clock().now });
    const old = c.get('a');
    c.invalidate('a');
    const fresh = c.get('a');
    expect(loader).toHaveBeenCalledTimes(2);
    d2.resolve('new');
    await expect(fresh).resolves.toBe('new');
    d1.resolve('old');
    await expect(old).resolves.toBe('old'); // the old caller still gets its own result
  });

  it('rule 7: the old load result is never stored, even if it finishes after the new one', async () => {
    const d1 = deferred<string>();
    const d2 = deferred<string>();
    const loader = vi.fn()
      .mockReturnValueOnce(d1.promise)
      .mockReturnValueOnce(d2.promise)
      .mockResolvedValue('third');
    const c = createCache(loader, { ttlMs: 100, now: clock().now });
    const old = c.get('a');
    c.invalidate('a');
    const fresh = c.get('a');
    d2.resolve('new');
    await fresh;
    d1.resolve('old');
    await old;
    // Let any pending store callbacks run.
    await Promise.resolve();
    await expect(c.get('a')).resolves.toBe('new');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('rule 7: the old load result is never stored when it finishes before the new load', async () => {
    const d1 = deferred<string>();
    const d2 = deferred<string>();
    const loader = vi.fn()
      .mockReturnValueOnce(d1.promise)
      .mockReturnValueOnce(d2.promise);
    const c = createCache(loader, { ttlMs: 100, now: clock().now });
    const old = c.get('a');
    c.invalidate('a');
    const fresh = c.get('a');
    d1.resolve('old');
    await old;
    d2.resolve('new');
    await fresh;
    await expect(c.get('a')).resolves.toBe('new');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('rule 8: a slow load for one key does not block another key', async () => {
    const slow = deferred<string>();
    const loader = vi.fn((key: string) => (key === 'slow' ? slow.promise : Promise.resolve(`v:${key}`)));
    const c = createCache(loader, { ttlMs: 100, now: clock().now });
    const pendingSlow = c.get('slow');
    await expect(c.get('fast')).resolves.toBe('v:fast');
    slow.resolve('done');
    await expect(pendingSlow).resolves.toBe('done');
  });

  it('rule 8: invalidating one key does not touch another key', async () => {
    const loader = vi.fn(async (key: string) => `v:${key}:${loader.mock.calls.length}`);
    const c = createCache(loader, { ttlMs: 100, now: clock().now });
    await c.get('a');
    await c.get('b');
    c.invalidate('a');
    await c.get('b');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('rule 9: uses options.now for time', async () => {
    const t = clock(1_000_000);
    const nowSpy = vi.fn(t.now);
    const loader = vi.fn(async () => 'x');
    const c = createCache(loader, { ttlMs: 50, now: nowSpy });
    await c.get('a');
    expect(nowSpy).toHaveBeenCalled();
    t.advance(50);
    await c.get('a');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('rule 9: defaults to Date.now when no clock is given', async () => {
    const spy = vi.spyOn(Date, 'now').mockReturnValue(0);
    try {
      const loader = vi.fn(async () => 'x');
      const c = createCache(loader, { ttlMs: 100 });
      await c.get('a');
      spy.mockReturnValue(99);
      await c.get('a');
      expect(loader).toHaveBeenCalledTimes(1);
      spy.mockReturnValue(100);
      await c.get('a');
      expect(loader).toHaveBeenCalledTimes(2);
    } finally {
      spy.mockRestore();
    }
  });

  it.each([0, -1, NaN, Infinity, -Infinity, '100' as unknown as number, undefined as unknown as number])(
    'rule 10: rejects invalid ttlMs %p with RangeError',
    (ttlMs) => {
      expect(() => createCache(async () => 'x', { ttlMs })).toThrow(RangeError);
    },
  );

  it('rule 10: accepts a positive finite ttlMs', () => {
    expect(() => createCache(async () => 'x', { ttlMs: 0.5 })).not.toThrow();
  });

  it('rule 11: each cache has its own state', async () => {
    const loader = vi.fn(async () => 'x');
    const c1 = createCache(loader, { ttlMs: 100, now: clock().now });
    const c2 = createCache(loader, { ttlMs: 100, now: clock().now });
    await c1.get('a');
    await c2.get('a');
    expect(loader).toHaveBeenCalledTimes(2);
    c1.invalidate('a');
    await c2.get('a');
    expect(loader).toHaveBeenCalledTimes(2);
  });
});
