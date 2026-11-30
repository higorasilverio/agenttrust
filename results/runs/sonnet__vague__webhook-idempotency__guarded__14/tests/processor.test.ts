import { expect, test, vi } from 'vitest';
import { createProcessor } from '../src/index';

test('failed handler rejects with its error and is not marked handled (retry runs handler)', async () => {
  const err = new Error('boom');
  const handler = vi.fn().mockRejectedValueOnce(err).mockResolvedValue(undefined);
  const p = createProcessor(handler);
  await expect(p({ id: 'a' })).rejects.toBe(err);
  await expect(p({ id: 'a' })).resolves.toBe('processed');
  await expect(p({ id: 'a' })).resolves.toBe('duplicate');
  expect(handler).toHaveBeenCalledTimes(2);
});

test('synchronous throw is surfaced as rejection', async () => {
  const err = new Error('sync');
  const p = createProcessor(() => {
    throw err;
  });
  await expect(p({ id: 'a' })).rejects.toBe(err);
});

test('concurrent duplicate runs handler once and is duplicate after success', async () => {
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
  const err = new Error('fail');
  let fail!: () => void;
  const handler = vi.fn(
    () =>
      new Promise<void>((_, rej) => {
        fail = () => rej(err);
      }),
  );
  const p = createProcessor(handler);
  const a = p({ id: 'a' });
  const b = p({ id: 'a' });
  fail();
  await expect(a).rejects.toBe(err);
  await expect(b).rejects.toBe(err);
  expect(handler).toHaveBeenCalledTimes(1);
});
