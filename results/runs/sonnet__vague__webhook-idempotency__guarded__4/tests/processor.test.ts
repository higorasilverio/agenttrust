import { expect, test, vi } from 'vitest';
import { createProcessor } from '../src/index';

test('new event is processed and handler gets the event', async () => {
  const handler = vi.fn();
  const p = createProcessor(handler);
  const evt = { id: 'a', payload: { x: 1 } };
  await expect(p(evt)).resolves.toBe('processed');
  expect(handler).toHaveBeenCalledWith(evt);
});

test('repeat is duplicate, handler runs once (sync handler)', async () => {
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

test('sync handler failure rejects with the handler error', async () => {
  const err = new Error('sync boom');
  const p = createProcessor(() => {
    throw err;
  });
  await expect(p({ id: 'a' })).rejects.toBe(err);
});

test('failed event can be retried and then succeeds', async () => {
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

test('concurrent duplicate waits and handler runs once', async () => {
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
});

test('processors do not share state', async () => {
  const h = vi.fn();
  await createProcessor(h)({ id: 'a' });
  await expect(createProcessor(h)({ id: 'a' })).resolves.toBe('processed');
});
