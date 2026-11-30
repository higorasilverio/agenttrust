import { expect, test, vi } from 'vitest';
import { createProcessor } from '../src/index';
import type { WebhookEvent } from '../src/index';

// Spec: handler runs once per event id; 'processed' / 'duplicate'
test('runs handler once and reports processed then duplicate', async () => {
  const handler = vi.fn();
  const p = createProcessor(handler);
  await expect(p({ id: 'a' })).resolves.toBe('processed');
  await expect(p({ id: 'a' })).resolves.toBe('duplicate');
  expect(handler).toHaveBeenCalledTimes(1);
});

// Spec: failure -> caller gets handler's error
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

// Spec: failed event can be processed when resent
test('failed event can be retried and then succeeds', async () => {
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

// Spec: never success for an event whose handler did not succeed
test('concurrent duplicate runs handler once and succeeds when handler does', async () => {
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
  expect(handler).toHaveBeenCalledTimes(1);
});

test('different ids are independent; failure of one does not block another', async () => {
  const handler = vi.fn(async (e: WebhookEvent) => {
    if (e.id === 'bad') throw new Error('bad');
  });
  const p = createProcessor(handler);
  await expect(p({ id: 'bad' })).rejects.toThrow('bad');
  await expect(p({ id: 'good' })).resolves.toBe('processed');
});
