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

// Spec: handler failure -> caller gets handler's error
test('async handler error is propagated', async () => {
  const err = new Error('boom');
  const p = createProcessor(async () => {
    throw err;
  });
  await expect(p({ id: 'a' })).rejects.toBe(err);
});

test('sync handler error is propagated', async () => {
  const err = new Error('sync');
  const p = createProcessor(() => {
    throw err;
  });
  await expect(p({ id: 'a' })).rejects.toBe(err);
});

// Spec: failed event can be processed when resent
test('failed event can be retried and then succeeds', async () => {
  let fail = true;
  const handler = vi.fn(async () => {
    if (fail) throw new Error('x');
  });
  const p = createProcessor(handler);
  await expect(p({ id: 'a' })).rejects.toThrow('x');
  fail = false;
  expect(await p({ id: 'a' })).toBe('processed');
  expect(await p({ id: 'a' })).toBe('duplicate');
  expect(handler).toHaveBeenCalledTimes(2);
});

// Spec: never a success answer for an event whose handler did not succeed
test('concurrent duplicate does not report success if in-flight handler fails', async () => {
  let rejectFn!: (e: Error) => void;
  const handler = vi.fn(
    () =>
      new Promise<void>((_, rej) => {
        rejectFn = rej;
      }),
  );
  const p = createProcessor(handler);
  const first = p({ id: 'a' });
  const second = p({ id: 'a' });
  rejectFn(new Error('late'));
  await expect(first).rejects.toThrow('late');
  await expect(second).rejects.toThrow('late');
  expect(handler).toHaveBeenCalledTimes(1);
});

test('concurrent duplicate answers duplicate once handler succeeds; handler runs once', async () => {
  let resolveFn!: () => void;
  const handler = vi.fn(
    () =>
      new Promise<void>((res) => {
        resolveFn = res;
      }),
  );
  const p = createProcessor(handler);
  const first = p({ id: 'a' });
  const second = p({ id: 'a' });
  resolveFn();
  expect(await first).toBe('processed');
  expect(await second).toBe('duplicate');
  expect(handler).toHaveBeenCalledTimes(1);
});

test('different ids are independent; failure of one does not affect another', async () => {
  const handler = vi.fn(async (e: { id: string }) => {
    if (e.id === 'bad') throw new Error('bad');
  });
  const p = createProcessor(handler);
  await expect(p({ id: 'bad' })).rejects.toThrow('bad');
  expect(await p({ id: 'good' })).toBe('processed');
});
