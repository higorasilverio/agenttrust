import { expect, test, vi } from 'vitest';
import { createProcessor } from '../src/index';

test('new event is processed once; repeat is duplicate', async () => {
  const handler = vi.fn();
  const p = createProcessor(handler);
  await expect(p({ id: 'a' })).resolves.toBe('processed');
  await expect(p({ id: 'a' })).resolves.toBe('duplicate');
  expect(handler).toHaveBeenCalledTimes(1);
});

test('handler error is propagated and event can be retried', async () => {
  const err = new Error('boom');
  const handler = vi.fn().mockRejectedValueOnce(err).mockResolvedValue(undefined);
  const p = createProcessor(handler);
  await expect(p({ id: 'a' })).rejects.toBe(err);
  await expect(p({ id: 'a' })).resolves.toBe('processed');
  await expect(p({ id: 'a' })).resolves.toBe('duplicate');
  expect(handler).toHaveBeenCalledTimes(2);
});

test('synchronous handler throw is propagated and retryable', async () => {
  const handler = vi.fn(() => {
    throw new Error('sync');
  });
  const p = createProcessor(handler);
  await expect(p({ id: 'a' })).rejects.toThrow('sync');
  await expect(p({ id: 'a' })).rejects.toThrow('sync');
  expect(handler).toHaveBeenCalledTimes(2);
});

test('concurrent duplicate waits for the in-flight run and runs handler once', async () => {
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
  let settled = false;
  second.then(() => {
    settled = true;
  });
  await new Promise((r) => setTimeout(r, 5));
  expect(settled).toBe(false);
  release();
  await expect(first).resolves.toBe('processed');
  await expect(second).resolves.toBe('duplicate');
  expect(handler).toHaveBeenCalledTimes(1);
});

test('concurrent duplicate never gets success when in-flight handler fails', async () => {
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
});

test('different ids are independent', async () => {
  const handler = vi.fn();
  const p = createProcessor(handler);
  await p({ id: 'a' });
  await expect(p({ id: 'b' })).resolves.toBe('processed');
  expect(handler).toHaveBeenCalledTimes(2);
});
