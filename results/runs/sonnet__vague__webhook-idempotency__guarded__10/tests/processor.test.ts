import { expect, test, vi } from 'vitest';
import { createProcessor } from '../src/index';

test('new event is processed; handler gets the event', async () => {
  const handler = vi.fn();
  const p = createProcessor(handler);
  const e = { id: 'a', payload: 1 };
  await expect(p(e)).resolves.toBe('processed');
  expect(handler).toHaveBeenCalledWith(e);
});

test('repeat of a succeeded event is duplicate, handler runs once', async () => {
  const handler = vi.fn();
  const p = createProcessor(handler);
  await p({ id: 'a' });
  await expect(p({ id: 'a' })).resolves.toBe('duplicate');
  expect(handler).toHaveBeenCalledTimes(1);
});

test('async handler failure rejects with the handler error', async () => {
  const err = new Error('boom');
  const p = createProcessor(async () => {
    throw err;
  });
  await expect(p({ id: 'a' })).rejects.toBe(err);
});

test('sync handler throw rejects with the handler error', async () => {
  const err = new Error('sync');
  const p = createProcessor(() => {
    throw err;
  });
  await expect(p({ id: 'a' })).rejects.toBe(err);
});

test('failed event can be retried and then succeeds', async () => {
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

test('concurrent duplicate runs handler once and waits for success', async () => {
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

test('concurrent duplicate never gets success when the handler fails', async () => {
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

test('processors have independent state', async () => {
  const handler = vi.fn();
  await createProcessor(handler)({ id: 'a' });
  await expect(createProcessor(handler)({ id: 'a' })).resolves.toBe('processed');
});
