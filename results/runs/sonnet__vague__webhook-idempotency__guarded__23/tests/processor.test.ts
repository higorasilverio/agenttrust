import { expect, test, vi } from 'vitest';
import { createProcessor } from '../src/index';

test('handler failure rejects with the handler error', async () => {
  const err = new Error('boom');
  const p = createProcessor(async () => {
    throw err;
  });
  await expect(p({ id: 'a' })).rejects.toBe(err);
});

test('synchronous handler throw rejects with the error', async () => {
  const err = new Error('sync');
  const p = createProcessor(() => {
    throw err;
  });
  await expect(p({ id: 'a' })).rejects.toBe(err);
});

test('failed event can be retried and then processed, then duplicate', async () => {
  let fail = true;
  const handler = vi.fn(async () => {
    if (fail) throw new Error('x');
  });
  const p = createProcessor(handler);
  await expect(p({ id: 'a' })).rejects.toThrow('x');
  fail = false;
  await expect(p({ id: 'a' })).resolves.toBe('processed');
  await expect(p({ id: 'a' })).resolves.toBe('duplicate');
  expect(handler).toHaveBeenCalledTimes(2);
});

test('concurrent same-id calls run handler once; second is duplicate', async () => {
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
  let fail!: (e: Error) => void;
  const handler = vi.fn(
    () =>
      new Promise<void>((_, rej) => {
        fail = rej;
      }),
  );
  const p = createProcessor(handler);
  const a = p({ id: 'a' });
  const b = p({ id: 'a' });
  const ra = expect(a).rejects.toThrow('nope');
  const rb = expect(b).rejects.toThrow('nope');
  fail(new Error('nope'));
  await ra;
  await rb;
  expect(handler).toHaveBeenCalledTimes(1);
});

test('sync handler succeeds and is deduplicated', async () => {
  const handler = vi.fn();
  const p = createProcessor(handler);
  await expect(p({ id: 'a', payload: 1 })).resolves.toBe('processed');
  await expect(p({ id: 'a' })).resolves.toBe('duplicate');
});
