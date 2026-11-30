import { expect, test, vi } from 'vitest';
import { createProcessor } from '../src/index';

// Spec: handler runs once per event id; 'processed' / 'duplicate'
test('runs once per id and reports duplicate (sequential)', async () => {
  const handler = vi.fn();
  const p = createProcessor(handler);
  expect(await p({ id: 'a' })).toBe('processed');
  expect(await p({ id: 'a' })).toBe('duplicate');
  expect(await p({ id: 'b' })).toBe('processed');
  expect(handler).toHaveBeenCalledTimes(2);
});

test('handler receives the event; sync handlers work', async () => {
  const handler = vi.fn();
  const ev = { id: 'a', payload: { x: 1 } };
  await createProcessor(handler)(ev);
  expect(handler).toHaveBeenCalledWith(ev);
});

// Spec: failure -> caller gets handler's error, event can be retried
test('async handler failure rejects with the same error and allows retry', async () => {
  const err = new Error('boom');
  const handler = vi.fn().mockRejectedValueOnce(err).mockResolvedValue(undefined);
  const p = createProcessor(handler);
  await expect(p({ id: 'a' })).rejects.toBe(err);
  expect(await p({ id: 'a' })).toBe('processed');
  expect(await p({ id: 'a' })).toBe('duplicate');
  expect(handler).toHaveBeenCalledTimes(2);
});

test('synchronous throw becomes a rejection and allows retry', async () => {
  const err = new Error('sync');
  let fail = true;
  const p = createProcessor(() => {
    if (fail) throw err;
  });
  await expect(p({ id: 'a' })).rejects.toBe(err);
  fail = false;
  expect(await p({ id: 'a' })).toBe('processed');
});

// Spec: never a success answer for an event whose handler did not succeed
test('concurrent duplicate runs handler once and is duplicate on success', async () => {
  let release!: () => void;
  const handler = vi.fn(() => new Promise<void>((r) => (release = r)));
  const p = createProcessor(handler);
  const first = p({ id: 'a' });
  const second = p({ id: 'a' });
  release();
  expect(await first).toBe('processed');
  expect(await second).toBe('duplicate');
  expect(handler).toHaveBeenCalledTimes(1);
});

test('concurrent duplicate gets no success answer when handler fails', async () => {
  let fail!: (e: Error) => void;
  const handler = vi.fn(() => new Promise<void>((_, rej) => (fail = rej)));
  const p = createProcessor(handler);
  const first = p({ id: 'a' });
  const second = p({ id: 'a' });
  const err = new Error('boom');
  fail(err);
  await expect(first).rejects.toBe(err);
  await expect(second).rejects.toBe(err);
  expect(handler).toHaveBeenCalledTimes(1);
});
