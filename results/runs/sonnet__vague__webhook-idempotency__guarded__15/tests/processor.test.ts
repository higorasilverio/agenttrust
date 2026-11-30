import { expect, test, vi } from 'vitest';
import { createProcessor } from '../src/index';

// Spec: handler runs once per id; 'processed' / 'duplicate' answers
test('runs once per id and answers processed then duplicate', async () => {
  const handler = vi.fn();
  const p = createProcessor(handler);
  await expect(p({ id: 'a' })).resolves.toBe('processed');
  await expect(p({ id: 'a' })).resolves.toBe('duplicate');
  await expect(p({ id: 'b' })).resolves.toBe('processed');
  expect(handler).toHaveBeenCalledTimes(2);
});

// Spec: handler failure -> caller gets the handler's error
test('async handler error is propagated', async () => {
  const err = new Error('boom');
  const p = createProcessor(async () => {
    throw err;
  });
  await expect(p({ id: 'a' })).rejects.toBe(err);
});

test('sync handler error is propagated as rejection', async () => {
  const err = new Error('sync');
  const p = createProcessor(() => {
    throw err;
  });
  await expect(p({ id: 'a' })).rejects.toBe(err);
});

// Spec: failed event can be processed when resent
test('failed event is retried and then processed', async () => {
  const handler = vi
    .fn()
    .mockRejectedValueOnce(new Error('fail'))
    .mockResolvedValueOnce(undefined);
  const p = createProcessor(handler);
  await expect(p({ id: 'a' })).rejects.toThrow('fail');
  await expect(p({ id: 'a' })).resolves.toBe('processed');
  await expect(p({ id: 'a' })).resolves.toBe('duplicate');
  expect(handler).toHaveBeenCalledTimes(2);
});

// Spec: never a success answer for an event whose handler did not succeed
test('concurrent duplicate succeeds only if first succeeds', async () => {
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
  await expect(first).resolves.toBe('processed');
  await expect(second).resolves.toBe('duplicate');
  expect(handler).toHaveBeenCalledTimes(1);
});

test('concurrent duplicate gets no success when first handler fails', async () => {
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
  const err = new Error('nope');
  fail(err);
  await expect(first).rejects.toBe(err);
  await expect(second).rejects.toBe(err);
  expect(handler).toHaveBeenCalledTimes(1);
});
