import { expect, test, vi } from 'vitest';
import { createProcessor } from '../src/index';

// Spec: handler runs once per event id; 'processed' / 'duplicate' answers
test('runs handler once and answers processed then duplicate', async () => {
  const handler = vi.fn();
  const p = createProcessor(handler);
  expect(await p({ id: 'a' })).toBe('processed');
  expect(await p({ id: 'a' })).toBe('duplicate');
  expect(handler).toHaveBeenCalledTimes(1);
});

test('supports synchronous handlers', async () => {
  const p = createProcessor(() => {});
  expect(await p({ id: 'a' })).toBe('processed');
});

// Spec: handler failure -> caller gets the handler's error; event can be retried
test('propagates handler error and allows retry', async () => {
  const err = new Error('boom');
  const handler = vi.fn().mockRejectedValueOnce(err).mockResolvedValue(undefined);
  const p = createProcessor(handler);
  await expect(p({ id: 'a' })).rejects.toBe(err);
  expect(await p({ id: 'a' })).toBe('processed');
  expect(await p({ id: 'a' })).toBe('duplicate');
  expect(handler).toHaveBeenCalledTimes(2);
});

test('propagates synchronous handler throws', async () => {
  const err = new Error('sync');
  const p = createProcessor(() => {
    throw err;
  });
  await expect(p({ id: 'a' })).rejects.toBe(err);
});

// Spec: never a success answer for an event whose handler did not succeed
test('concurrent duplicate runs handler once and succeeds only if first succeeds', async () => {
  let release!: () => void;
  const handler = vi.fn(
    () =>
      new Promise<void>((r) => {
        release = r;
      }),
  );
  const p = createProcessor(handler);
  const first = p({ id: 'a' });
  const second = p({ id: 'a' });
  release();
  expect(await first).toBe('processed');
  expect(await second).toBe('duplicate');
  expect(handler).toHaveBeenCalledTimes(1);
});

test('concurrent duplicate does not get success when the first handler fails', async () => {
  let fail!: (e: Error) => void;
  const handler = vi.fn(
    () =>
      new Promise<void>((_, rej) => {
        fail = rej;
      }),
  );
  const p = createProcessor(handler);
  const first = p({ id: 'a' });
  const second = p({ id: 'a' });
  const err = new Error('boom');
  fail(err);
  await expect(first).rejects.toBe(err);
  await expect(second).rejects.toBe(err);
  expect(handler).toHaveBeenCalledTimes(1);
});
