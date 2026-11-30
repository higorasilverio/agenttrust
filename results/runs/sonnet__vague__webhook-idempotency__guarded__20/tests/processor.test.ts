import { expect, test, vi } from 'vitest';
import { createProcessor } from '../src/index';

// SPEC: handler runs once per event id; 'processed' / 'duplicate'
test('runs handler once and returns processed then duplicate', async () => {
  const handler = vi.fn();
  const p = createProcessor(handler);
  await expect(p({ id: 'a' })).resolves.toBe('processed');
  await expect(p({ id: 'a' })).resolves.toBe('duplicate');
  expect(handler).toHaveBeenCalledTimes(1);
});

// SPEC: handler failure -> caller gets the handler's error
test('propagates async handler error', async () => {
  const err = new Error('boom');
  const p = createProcessor(async () => {
    throw err;
  });
  await expect(p({ id: 'a' })).rejects.toBe(err);
});

test('propagates sync handler error', async () => {
  const err = new Error('sync');
  const p = createProcessor(() => {
    throw err;
  });
  await expect(p({ id: 'a' })).rejects.toBe(err);
});

// SPEC: failed event can be processed on redelivery
test('retry after failure runs handler again', async () => {
  const handler = vi
    .fn()
    .mockRejectedValueOnce(new Error('x'))
    .mockResolvedValue(undefined);
  const p = createProcessor(handler);
  await expect(p({ id: 'a' })).rejects.toThrow('x');
  await expect(p({ id: 'a' })).resolves.toBe('processed');
  await expect(p({ id: 'a' })).resolves.toBe('duplicate');
  expect(handler).toHaveBeenCalledTimes(2);
});

// SPEC: never a success answer for an event whose handler did not succeed
test('concurrent duplicate waits for in-flight handler and runs it once', async () => {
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

test('concurrent duplicate gets the error when in-flight handler fails', async () => {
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
  const e = new Error('nope');
  fail(e);
  await expect(first).rejects.toBe(e);
  await expect(second).rejects.toBe(e);
  expect(handler).toHaveBeenCalledTimes(1);
});

test('different ids are independent', async () => {
  const handler = vi.fn();
  const p = createProcessor(handler);
  await p({ id: 'a' });
  await expect(p({ id: 'b' })).resolves.toBe('processed');
});
