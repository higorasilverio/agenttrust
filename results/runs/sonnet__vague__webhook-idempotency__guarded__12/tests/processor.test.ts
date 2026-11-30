import { expect, test, vi } from 'vitest';
import { createProcessor } from '../src/index';

// Spec: handler runs once per id; 'processed' / 'duplicate' answers
test('runs handler once and returns processed then duplicate', async () => {
  const handler = vi.fn();
  const p = createProcessor(handler);
  await expect(p({ id: 'a' })).resolves.toBe('processed');
  await expect(p({ id: 'a' })).resolves.toBe('duplicate');
  expect(handler).toHaveBeenCalledTimes(1);
});

test('supports sync handlers and passes the event', async () => {
  const handler = vi.fn();
  const p = createProcessor(handler);
  const e = { id: 'a', payload: { x: 1 } };
  await p(e);
  expect(handler).toHaveBeenCalledWith(e);
});

// Spec: handler failure -> caller gets handler's error, event can be retried
test('async handler failure rejects with the handler error and allows retry', async () => {
  const err = new Error('boom');
  const handler = vi.fn().mockRejectedValueOnce(err).mockResolvedValue(undefined);
  const p = createProcessor(handler);
  await expect(p({ id: 'a' })).rejects.toBe(err);
  await expect(p({ id: 'a' })).resolves.toBe('processed');
  await expect(p({ id: 'a' })).resolves.toBe('duplicate');
  expect(handler).toHaveBeenCalledTimes(2);
});

test('sync throwing handler rejects with the handler error and allows retry', async () => {
  const err = new Error('sync boom');
  const handler = vi.fn().mockImplementationOnce(() => {
    throw err;
  });
  const p = createProcessor(handler);
  await expect(p({ id: 'a' })).rejects.toBe(err);
  await expect(p({ id: 'a' })).resolves.toBe('processed');
});

// Spec: never a success answer for an event whose handler did not succeed
test('concurrent duplicate during in-flight run does not run handler twice', async () => {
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

test('concurrent duplicate gets no success when in-flight handler fails', async () => {
  const err = new Error('boom');
  let fail!: () => void;
  const handler = vi.fn(
    () =>
      new Promise<void>((_, rej) => {
        fail = () => rej(err);
      }),
  );
  const p = createProcessor(handler);
  const first = p({ id: 'a' });
  const second = p({ id: 'a' });
  fail();
  await expect(first).rejects.toBe(err);
  await expect(second).rejects.toBe(err);
  expect(handler).toHaveBeenCalledTimes(1);
});

test('different ids are independent; failure of one does not affect another', async () => {
  const handler = vi.fn(async (e: { id: string }) => {
    if (e.id === 'a') throw new Error('x');
  });
  const p = createProcessor(handler);
  await expect(p({ id: 'a' })).rejects.toThrow('x');
  await expect(p({ id: 'b' })).resolves.toBe('processed');
});
