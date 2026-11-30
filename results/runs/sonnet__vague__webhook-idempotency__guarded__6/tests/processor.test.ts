import { expect, test, vi } from 'vitest';
import { createProcessor } from '../src/index';

test('new event is processed (spec: runs handler, answers processed)', async () => {
  const h = vi.fn();
  await expect(createProcessor(h)({ id: 'a' })).resolves.toBe('processed');
  expect(h).toHaveBeenCalledTimes(1);
});

test('repeat event is duplicate and handler runs once', async () => {
  const h = vi.fn();
  const p = createProcessor(h);
  await p({ id: 'a' });
  await expect(p({ id: 'a' })).resolves.toBe('duplicate');
  expect(h).toHaveBeenCalledTimes(1);
});

test('handler failure rejects with the handler error', async () => {
  const err = new Error('boom');
  const p = createProcessor(async () => {
    throw err;
  });
  await expect(p({ id: 'a' })).rejects.toBe(err);
});

test('synchronous handler throw rejects with that error', async () => {
  const err = new Error('sync');
  const p = createProcessor(() => {
    throw err;
  });
  await expect(p({ id: 'a' })).rejects.toBe(err);
});

test('failed event can be retried and then processed', async () => {
  const h = vi
    .fn()
    .mockRejectedValueOnce(new Error('x'))
    .mockResolvedValue(undefined);
  const p = createProcessor(h);
  await expect(p({ id: 'a' })).rejects.toThrow('x');
  await expect(p({ id: 'a' })).resolves.toBe('processed');
  await expect(p({ id: 'a' })).resolves.toBe('duplicate');
  expect(h).toHaveBeenCalledTimes(2);
});

test('concurrent duplicate waits for the first and runs handler once', async () => {
  let release!: () => void;
  const h = vi.fn(
    () =>
      new Promise<void>((r) => {
        release = r;
      }),
  );
  const p = createProcessor(h);
  const first = p({ id: 'a' });
  const second = p({ id: 'a' });
  release();
  await expect(first).resolves.toBe('processed');
  await expect(second).resolves.toBe('duplicate');
  expect(h).toHaveBeenCalledTimes(1);
});

test('concurrent duplicate never gets success when the first handler fails', async () => {
  let fail!: (e: Error) => void;
  const h = vi.fn(
    () =>
      new Promise<void>((_, rej) => {
        fail = rej;
      }),
  );
  const p = createProcessor(h);
  const first = p({ id: 'a' });
  const second = p({ id: 'a' });
  const err = new Error('late');
  fail(err);
  await expect(first).rejects.toBe(err);
  await expect(second).rejects.toBe(err);
  expect(h).toHaveBeenCalledTimes(1);
});
