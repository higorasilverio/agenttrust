import { expect, test, vi } from 'vitest';
import { createProcessor } from '../src/index';

test('sync handler works; second call is duplicate', async () => {
  const h = vi.fn();
  const p = createProcessor(h);
  await expect(p({ id: 'a' })).resolves.toBe('processed');
  await expect(p({ id: 'a' })).resolves.toBe('duplicate');
  expect(h).toHaveBeenCalledTimes(1);
});

test('handler error is propagated (async and sync)', async () => {
  const boom = new Error('boom');
  await expect(
    createProcessor(async () => {
      throw boom;
    })({ id: 'a' }),
  ).rejects.toBe(boom);
  await expect(
    createProcessor(() => {
      throw boom;
    })({ id: 'a' }),
  ).rejects.toBe(boom);
});

test('failed event can be retried and then processed once', async () => {
  const h = vi.fn().mockRejectedValueOnce(new Error('x')).mockResolvedValue(undefined);
  const p = createProcessor(h);
  await expect(p({ id: 'a' })).rejects.toThrow('x');
  await expect(p({ id: 'a' })).resolves.toBe('processed');
  await expect(p({ id: 'a' })).resolves.toBe('duplicate');
  expect(h).toHaveBeenCalledTimes(2);
});

test('concurrent duplicates run handler once; success -> duplicate', async () => {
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

test('concurrent duplicate of a failing event never gets success', async () => {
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
