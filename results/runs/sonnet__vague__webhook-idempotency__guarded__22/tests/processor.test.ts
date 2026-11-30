import { expect, test, vi } from 'vitest';
import { createProcessor } from '../src/index';

test('failed handler rejects with its error', async () => {
  const err = new Error('boom');
  const p = createProcessor(async () => {
    throw err;
  });
  await expect(p({ id: 'a' })).rejects.toBe(err);
});

test('synchronous throw rejects with its error', async () => {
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

test('concurrent duplicates run handler once', async () => {
  const h = vi.fn(() => new Promise<void>((r) => setTimeout(r, 10)));
  const p = createProcessor(h);
  const res = await Promise.all([p({ id: 'a' }), p({ id: 'a' })]);
  expect(res).toEqual(['processed', 'duplicate']);
  expect(h).toHaveBeenCalledTimes(1);
});

test('concurrent duplicate never succeeds when handler fails', async () => {
  const p = createProcessor(
    () => new Promise<void>((_, rej) => setTimeout(() => rej(new Error('f')), 10)),
  );
  const res = await Promise.allSettled([p({ id: 'a' }), p({ id: 'a' })]);
  expect(res.map((r) => r.status)).toEqual(['rejected', 'rejected']);
});

test('sync handler works', async () => {
  const p = createProcessor(() => {});
  await expect(p({ id: 'a' })).resolves.toBe('processed');
});
