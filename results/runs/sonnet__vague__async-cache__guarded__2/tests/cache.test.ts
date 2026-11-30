import { expect, test, vi } from 'vitest';
import { createCache } from '../src/index';

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

test('ttl: value is reused before ttl and reloaded after', async () => {
  let t = 0;
  const loader = vi.fn(async (k: string) => `${k}${t}`);
  const c = createCache(loader, { ttlMs: 100, now: () => t });
  await c.get('a');
  t = 99;
  await c.get('a');
  expect(loader).toHaveBeenCalledTimes(1);
  t = 100;
  await expect(c.get('a')).resolves.toBe('a100');
  expect(loader).toHaveBeenCalledTimes(2);
});

test('keys are cached independently', async () => {
  const loader = vi.fn(async (k: string) => k);
  const c = createCache(loader, { ttlMs: 100, now: () => 0 });
  await c.get('a');
  await c.get('b');
  expect(loader).toHaveBeenCalledTimes(2);
});

test('concurrent gets share one loader call', async () => {
  const d = deferred<string>();
  const loader = vi.fn((_k: string) => d.promise);
  const c = createCache(loader, { ttlMs: 100, now: () => 0 });
  const ps = [c.get('a'), c.get('a'), c.get('a')];
  d.resolve('x');
  await expect(Promise.all(ps)).resolves.toEqual(['x', 'x', 'x']);
  expect(loader).toHaveBeenCalledTimes(1);
});

test('loader failure goes to all callers and is not cached', async () => {
  const d = deferred<string>();
  const loader = vi
    .fn<(k: string) => Promise<string>>()
    .mockReturnValueOnce(d.promise)
    .mockResolvedValue('ok');
  const c = createCache(loader, { ttlMs: 100, now: () => 0 });
  const p1 = c.get('a');
  const p2 = c.get('a');
  d.reject(new Error('boom'));
  await expect(p1).rejects.toThrow('boom');
  await expect(p2).rejects.toThrow('boom');
  await expect(c.get('a')).resolves.toBe('ok');
  expect(loader).toHaveBeenCalledTimes(2);
});

test('synchronous loader throw is a rejection and not cached', async () => {
  const loader = vi
    .fn<(k: string) => Promise<string>>()
    .mockImplementationOnce(() => {
      throw new Error('sync');
    })
    .mockResolvedValue('ok');
  const c = createCache(loader, { ttlMs: 100, now: () => 0 });
  await expect(c.get('a')).rejects.toThrow('sync');
  await expect(c.get('a')).resolves.toBe('ok');
});

test('invalidate during an in-flight load: old value is never served afterwards', async () => {
  const old = deferred<string>();
  const loader = vi
    .fn<(k: string) => Promise<string>>()
    .mockReturnValueOnce(old.promise)
    .mockResolvedValue('new');
  const c = createCache(loader, { ttlMs: 1000, now: () => 0 });
  const p1 = c.get('a');
  c.invalidate('a');
  const p2 = c.get('a');
  await expect(p2).resolves.toBe('new');
  old.resolve('old');
  await p1;
  await expect(c.get('a')).resolves.toBe('new');
  expect(loader).toHaveBeenCalledTimes(2);
});

test('stale in-flight load finishing after invalidate is not cached', async () => {
  const old = deferred<string>();
  const loader = vi
    .fn<(k: string) => Promise<string>>()
    .mockReturnValueOnce(old.promise)
    .mockResolvedValue('new');
  const c = createCache(loader, { ttlMs: 1000, now: () => 0 });
  const p1 = c.get('a');
  c.invalidate('a');
  old.resolve('old');
  await p1;
  await expect(c.get('a')).resolves.toBe('new');
});

test('invalid options throw RangeError', () => {
  const l = async () => 1;
  for (const ttlMs of [-1, NaN, Infinity, '5' as unknown as number]) {
    expect(() => createCache(l, { ttlMs })).toThrow(RangeError);
  }
  expect(() => createCache(l, { ttlMs: 1, now: 5 as unknown as () => number })).toThrow(RangeError);
});
