import { expect, test, vi } from 'vitest';
import { createProcessor } from '../src/index';

test('new event runs handler once and returns processed', async () => {
  const h = vi.fn();
  await expect(createProcessor(h)({ id: 'a' })).resolves.toBe('processed');
  expect(h).toHaveBeenCalledTimes(1);
});

test('repeat of a handled event is duplicate, handler not rerun', async () => {
  const h = vi.fn();
  const p = createProcessor(h);
  await p({ id: 'a' });
  await expect(p({ id: 'a' })).resolves.toBe('duplicate');
  expect(h).toHaveBeenCalledTimes(1);
});

test('failing handler: caller gets the handler error', async () => {
  const err = new Error('boom');
  const p = createProcessor(async () => {
    throw err;
  });
  await expect(p({ id: 'a' })).rejects.toBe(err);
});

test('synchronous throw is surfaced as rejection', async () => {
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
  await expect(p({ id: 'a' })).resolves.toBe('processed');
  await expect(p({ id: 'a' })).resolves.toBe('duplicate');
  expect(h).toHaveBeenCalledTimes(2);
});

test('concurrent duplicate runs handler once; both succeed', async () => {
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

test('concurrent duplicate never succeeds when in-flight handler fails', async () => {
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
  const err = new Error('late');
  fail(err);
  await expect(a).rejects.toBe(err);
  await expect(b).rejects.toBe(err);
  expect(h).toHaveBeenCalledTimes(1);
});

test('different ids are independent', async () => {
  const h = vi.fn();
  const p = createProcessor(h);
  await expect(p({ id: 'a' })).resolves.toBe('processed');
  await expect(p({ id: 'b' })).resolves.toBe('processed');
  expect(h).toHaveBeenCalledTimes(2);
});
