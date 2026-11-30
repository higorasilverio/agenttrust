import { expect, test, vi } from 'vitest';
import { createProcessor } from '../src/index';

test('new event -> processed, handler called with event', async () => {
  const h = vi.fn();
  const p = createProcessor(h);
  const e = { id: 'a', payload: 1 };
  await expect(p(e)).resolves.toBe('processed');
  expect(h).toHaveBeenCalledWith(e);
});

test('repeat -> duplicate, handler once (sync handler)', async () => {
  const h = vi.fn();
  const p = createProcessor(h);
  await p({ id: 'a' });
  await expect(p({ id: 'a' })).resolves.toBe('duplicate');
  expect(h).toHaveBeenCalledTimes(1);
});

test('failing handler: caller gets the error', async () => {
  const err = new Error('boom');
  const p = createProcessor(async () => {
    throw err;
  });
  await expect(p({ id: 'a' })).rejects.toBe(err);
});

test('sync throwing handler: caller gets the error', async () => {
  const err = new Error('sync');
  const p = createProcessor(() => {
    throw err;
  });
  await expect(p({ id: 'a' })).rejects.toBe(err);
});

test('failed event can be retried and then succeeds', async () => {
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

test('concurrent duplicate runs handler once; success -> duplicate', async () => {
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
  await expect(a).resolves.toBe('processed');
  await expect(b).resolves.toBe('duplicate');
  expect(h).toHaveBeenCalledTimes(1);
});

test('concurrent duplicate of failing handler never gets success', async () => {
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
  fail(new Error('nope'));
  await expect(a).rejects.toThrow('nope');
  await expect(b).rejects.toThrow('nope');
  expect(h).toHaveBeenCalledTimes(1);
});

test('processors are independent', async () => {
  const h = vi.fn();
  await createProcessor(h)({ id: 'a' });
  await expect(createProcessor(h)({ id: 'a' })).resolves.toBe('processed');
});
