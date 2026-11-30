import { expect, test, vi } from 'vitest';
import { createProcessor } from '../src/index';

test('failed handler rejects with its error (async)', async () => {
  const err = new Error('boom');
  const p = createProcessor(async () => {
    throw err;
  });
  await expect(p({ id: 'a' })).rejects.toBe(err);
});

test('failed handler rejects with its error (sync throw)', async () => {
  const err = new Error('sync');
  const p = createProcessor(() => {
    throw err;
  });
  await expect(p({ id: 'a' })).rejects.toBe(err);
});

test('failed event can be retried and then processed, then is duplicate', async () => {
  let fail = true;
  const handler = vi.fn(async () => {
    if (fail) throw new Error('x');
  });
  const p = createProcessor(handler);
  await expect(p({ id: 'a' })).rejects.toThrow('x');
  fail = false;
  await expect(p({ id: 'a' })).resolves.toBe('processed');
  await expect(p({ id: 'a' })).resolves.toBe('duplicate');
  expect(handler).toHaveBeenCalledTimes(2);
});

test('concurrent duplicate runs handler once and is duplicate on success', async () => {
  let release!: () => void;
  const handler = vi.fn(
    () =>
      new Promise<void>((r) => {
        release = r;
      }),
  );
  const p = createProcessor(handler);
  const a = p({ id: 'a' });
  const b = p({ id: 'a' });
  release();
  await expect(a).resolves.toBe('processed');
  await expect(b).resolves.toBe('duplicate');
  expect(handler).toHaveBeenCalledTimes(1);
});

test('concurrent duplicate never gets success when handler fails', async () => {
  let fail!: (e: Error) => void;
  const handler = vi.fn(
    () =>
      new Promise<void>((_, rej) => {
        fail = rej;
      }),
  );
  const p = createProcessor(handler);
  const a = p({ id: 'a' });
  const b = p({ id: 'a' });
  const err = new Error('nope');
  fail(err);
  await expect(a).rejects.toBe(err);
  await expect(b).rejects.toBe(err);
  expect(handler).toHaveBeenCalledTimes(1);
});

test('processors keep independent state', async () => {
  const h = vi.fn(async () => {});
  await createProcessor(h)({ id: 'a' });
  await expect(createProcessor(h)({ id: 'a' })).resolves.toBe('processed');
});
