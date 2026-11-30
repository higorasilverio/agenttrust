import { expect, test, vi } from 'vitest';
import { createProcessor } from '../src/index';

test('handler runs once per id; repeat is duplicate', async () => {
  const h = vi.fn();
  const p = createProcessor(h);
  expect(await p({ id: 'a' })).toBe('processed');
  expect(await p({ id: 'a' })).toBe('duplicate');
  expect(h).toHaveBeenCalledTimes(1);
});

test('handler error is propagated to caller (async and sync)', async () => {
  const e1 = new Error('async');
  const p1 = createProcessor(async () => {
    throw e1;
  });
  await expect(p1({ id: 'a' })).rejects.toBe(e1);
  const e2 = new Error('sync');
  const p2 = createProcessor(() => {
    throw e2;
  });
  await expect(p2({ id: 'a' })).rejects.toBe(e2);
});

test('failed event can be retried and then processed', async () => {
  const h = vi
    .fn()
    .mockRejectedValueOnce(new Error('boom'))
    .mockResolvedValue(undefined);
  const p = createProcessor(h);
  await expect(p({ id: 'a' })).rejects.toThrow('boom');
  expect(await p({ id: 'a' })).toBe('processed');
  expect(await p({ id: 'a' })).toBe('duplicate');
  expect(h).toHaveBeenCalledTimes(2);
});

test('concurrent duplicate runs handler once and succeeds only if original does', async () => {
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

test('concurrent duplicate of a failing handler also gets the error', async () => {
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
  const err = new Error('nope');
  fail(err);
  await expect(a).rejects.toBe(err);
  await expect(b).rejects.toBe(err);
  expect(h).toHaveBeenCalledTimes(1);
});
