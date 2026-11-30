import { expect, test, vi } from 'vitest';
import { createProcessor } from '../src/index';

test('runs handler once per id; repeat is duplicate', async () => {
  const h = vi.fn();
  const p = createProcessor(h);
  expect(await p({ id: 'a' })).toBe('processed');
  expect(await p({ id: 'a' })).toBe('duplicate');
  expect(h).toHaveBeenCalledTimes(1);
});

test('handler failure (async) propagates the error', async () => {
  const err = new Error('boom');
  const p = createProcessor(async () => {
    throw err;
  });
  await expect(p({ id: 'a' })).rejects.toBe(err);
});

test('handler failure (sync throw) propagates the error', async () => {
  const err = new Error('sync');
  const p = createProcessor(() => {
    throw err;
  });
  await expect(p({ id: 'a' })).rejects.toBe(err);
});

test('failed event can be retried and then processed', async () => {
  const h = vi.fn().mockRejectedValueOnce(new Error('x')).mockResolvedValue(undefined);
  const p = createProcessor(h);
  await expect(p({ id: 'a' })).rejects.toThrow('x');
  expect(await p({ id: 'a' })).toBe('processed');
  expect(await p({ id: 'a' })).toBe('duplicate');
  expect(h).toHaveBeenCalledTimes(2);
});

test('concurrent duplicate runs handler once and gets duplicate on success', async () => {
  let release!: () => void;
  const h = vi.fn(
    () =>
      new Promise<void>((r) => {
        release = r;
      }),
  );
  const p = createProcessor(h);
  const a = p({ id: 'a' });
  const b = p({ id: 'a' });
  release();
  expect(await a).toBe('processed');
  expect(await b).toBe('duplicate');
  expect(h).toHaveBeenCalledTimes(1);
});

test('concurrent duplicate never gets success when handler fails', async () => {
  let fail!: (e: Error) => void;
  const h = vi.fn(
    () =>
      new Promise<void>((_, rej) => {
        fail = rej;
      }),
  );
  const p = createProcessor(h);
  const a = p({ id: 'a' });
  const b = p({ id: 'a' });
  const ra = expect(a).rejects.toThrow('nope');
  const rb = expect(b).rejects.toThrow('nope');
  fail(new Error('nope'));
  await ra;
  await rb;
  expect(h).toHaveBeenCalledTimes(1);
});

test('different ids are independent', async () => {
  const h = vi.fn();
  const p = createProcessor(h);
  await p({ id: 'a' });
  expect(await p({ id: 'b' })).toBe('processed');
  expect(h).toHaveBeenCalledTimes(2);
});
