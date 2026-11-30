import { expect, test, vi } from 'vitest';
import { createProcessor } from '../src/index';

// SPEC: handler runs once per event id; 'processed' / 'duplicate'
test('processes once, then duplicate (sequential)', async () => {
  const h = vi.fn(async () => {});
  const p = createProcessor(h);
  expect(await p({ id: 'a' })).toBe('processed');
  expect(await p({ id: 'a' })).toBe('duplicate');
  expect(h).toHaveBeenCalledTimes(1);
});

test('handler receives the event; sync handlers work', async () => {
  const h = vi.fn();
  const p = createProcessor(h);
  const ev = { id: 'a', payload: { x: 1 } };
  expect(await p(ev)).toBe('processed');
  expect(h).toHaveBeenCalledWith(ev);
});

// SPEC: handler failure -> caller gets the handler's error; event can be retried
test('rejects with the handler error and allows retry', async () => {
  const err = new Error('boom');
  const h = vi.fn().mockRejectedValueOnce(err).mockResolvedValue(undefined);
  const p = createProcessor(h);
  await expect(p({ id: 'a' })).rejects.toBe(err);
  expect(await p({ id: 'a' })).toBe('processed');
  expect(await p({ id: 'a' })).toBe('duplicate');
  expect(h).toHaveBeenCalledTimes(2);
});

test('synchronous throw is surfaced as a rejection', async () => {
  const err = new Error('sync');
  const p = createProcessor(() => {
    throw err;
  });
  await expect(p({ id: 'a' })).rejects.toBe(err);
});

// SPEC: never a success answer for an event whose handler did not succeed
test('concurrent duplicate while in flight waits and gets duplicate', async () => {
  let release!: () => void;
  const h = vi.fn(() => new Promise<void>((r) => (release = r)));
  const p = createProcessor(h);
  const first = p({ id: 'a' });
  const second = p({ id: 'a' });
  release();
  expect(await first).toBe('processed');
  expect(await second).toBe('duplicate');
  expect(h).toHaveBeenCalledTimes(1);
});

test('concurrent duplicate never reports success when first handler fails', async () => {
  const err = new Error('boom');
  let rejectFirst!: (e: Error) => void;
  const h = vi
    .fn()
    .mockImplementationOnce(() => new Promise<void>((_, rej) => (rejectFirst = rej)))
    .mockRejectedValueOnce(err);
  const p = createProcessor(h);
  const first = p({ id: 'a' });
  const second = p({ id: 'a' });
  rejectFirst(err);
  await expect(first).rejects.toBe(err);
  await expect(second).rejects.toBe(err);
  expect(await p({ id: 'a' })).toBe('processed');
});

test('failed event does not block other ids', async () => {
  const h = vi.fn().mockRejectedValueOnce(new Error('x')).mockResolvedValue(undefined);
  const p = createProcessor(h);
  await expect(p({ id: 'a' })).rejects.toThrow('x');
  expect(await p({ id: 'b' })).toBe('processed');
});
