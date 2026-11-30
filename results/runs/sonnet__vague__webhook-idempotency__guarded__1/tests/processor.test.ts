import { expect, test, vi } from 'vitest';
import { createProcessor } from '../src/index';

test('spec: handler runs once per id; processed then duplicate', async () => {
  const h = vi.fn();
  const p = createProcessor(h);
  expect(await p({ id: 'a' })).toBe('processed');
  expect(await p({ id: 'a' })).toBe('duplicate');
  expect(h).toHaveBeenCalledTimes(1);
});

test('spec: handler error is propagated to caller', async () => {
  const err = new Error('boom');
  const p = createProcessor(async () => {
    throw err;
  });
  await expect(p({ id: 'a' })).rejects.toBe(err);
});

test('spec: sync handler throw is propagated', async () => {
  const err = new Error('sync');
  const p = createProcessor(() => {
    throw err;
  });
  await expect(p({ id: 'a' })).rejects.toBe(err);
});

test('spec: failed event can be retried and then processed', async () => {
  const h = vi
    .fn()
    .mockRejectedValueOnce(new Error('x'))
    .mockResolvedValue(undefined);
  const p = createProcessor(h);
  await expect(p({ id: 'a' })).rejects.toThrow('x');
  expect(await p({ id: 'a' })).toBe('processed');
  expect(await p({ id: 'a' })).toBe('duplicate');
  expect(h).toHaveBeenCalledTimes(2);
});

test('spec: concurrent duplicate runs handler once, succeeds if first does', async () => {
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

test('spec: concurrent duplicate gets no success when first fails', async () => {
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
