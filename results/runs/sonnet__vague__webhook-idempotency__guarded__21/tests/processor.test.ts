import { expect, test, vi } from 'vitest';
import { createProcessor } from '../src/index';

test('spec: handler runs once per id; processed then duplicate', async () => {
  const h = vi.fn();
  const p = createProcessor(h);
  expect(await p({ id: 'a' })).toBe('processed');
  expect(await p({ id: 'a' })).toBe('duplicate');
  expect(h).toHaveBeenCalledTimes(1);
});

test('spec: sync handlers work', async () => {
  const p = createProcessor(() => {});
  expect(await p({ id: 'a' })).toBe('processed');
});

test('spec: handler error is propagated and event can be retried', async () => {
  const err = new Error('boom');
  const h = vi.fn().mockRejectedValueOnce(err).mockResolvedValue(undefined);
  const p = createProcessor(h);
  await expect(p({ id: 'a' })).rejects.toBe(err);
  expect(await p({ id: 'a' })).toBe('processed');
  expect(await p({ id: 'a' })).toBe('duplicate');
  expect(h).toHaveBeenCalledTimes(2);
});

test('spec: sync throw is propagated as rejection', async () => {
  const err = new Error('sync');
  const p = createProcessor(() => {
    throw err;
  });
  await expect(p({ id: 'a' })).rejects.toBe(err);
});

test('spec: concurrent duplicate runs handler once and succeeds only if original did', async () => {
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

test('spec: concurrent duplicate never succeeds when handler fails', async () => {
  let fail!: (e: Error) => void;
  const h = vi.fn(() => new Promise<void>((_, rej) => (fail = rej)));
  const p = createProcessor(h);
  const first = p({ id: 'a' });
  const second = p({ id: 'a' });
  const err = new Error('x');
  fail(err);
  await expect(first).rejects.toBe(err);
  await expect(second).rejects.toBe(err);
  expect(h).toHaveBeenCalledTimes(1);
});
