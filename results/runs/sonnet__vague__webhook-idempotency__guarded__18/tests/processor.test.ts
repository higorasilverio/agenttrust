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

// Spec: failing handler -> caller gets handler's error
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

// Spec: failed event can be processed on redelivery
test('event can be retried after failure', async () => {
  const handler = vi
    .fn()
    .mockRejectedValueOnce(new Error('x'))
    .mockResolvedValue(undefined);
  const p = createProcessor(handler);
  await expect(p({ id: 'a' })).rejects.toThrow('x');
  expect(await p({ id: 'a' })).toBe('processed');
  expect(await p({ id: 'a' })).toBe('duplicate');
  expect(handler).toHaveBeenCalledTimes(2);
});

// Spec: never success for an event whose handler did not succeed (concurrent case)
test('concurrent duplicate runs handler once and shares success', async () => {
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

test('concurrent duplicate of a failing event gets the error, not success', async () => {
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

test('failure of one id does not affect another', async () => {
  const p = createProcessor((e) => {
    if (e.id === 'bad') throw new Error('bad');
  });
  await expect(p({ id: 'bad' })).rejects.toThrow('bad');
  expect(await p({ id: 'good' })).toBe('processed');
});
