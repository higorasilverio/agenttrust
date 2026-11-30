import { expect, test, vi } from 'vitest';
import { createProcessor } from '../src/index';

test('new event is processed (spec: runs handler, answers processed)', async () => {
  const h = vi.fn();
  await expect(createProcessor(h)({ id: 'a' })).resolves.toBe('processed');
  expect(h).toHaveBeenCalledTimes(1);
});

test('repeat event is duplicate, handler runs once (spec: once per id)', async () => {
  const h = vi.fn();
  const p = createProcessor(h);
  await p({ id: 'a' });
  await expect(p({ id: 'a' })).resolves.toBe('duplicate');
  expect(h).toHaveBeenCalledTimes(1);
});

test('handler error is propagated (async and sync)', async () => {
  const e = new Error('boom');
  await expect(createProcessor(async () => { throw e; })({ id: 'a' })).rejects.toBe(e);
  await expect(createProcessor(() => { throw e; })({ id: 'a' })).rejects.toBe(e);
});

test('failed event can be retried and then succeeds', async () => {
  const h = vi.fn().mockRejectedValueOnce(new Error('x')).mockResolvedValue(undefined);
  const p = createProcessor(h);
  await expect(p({ id: 'a' })).rejects.toThrow('x');
  await expect(p({ id: 'a' })).resolves.toBe('processed');
  await expect(p({ id: 'a' })).resolves.toBe('duplicate');
  expect(h).toHaveBeenCalledTimes(2);
});

test('concurrent duplicate while in flight runs handler once', async () => {
  let release!: () => void;
  const h = vi.fn(() => new Promise<void>((r) => { release = r; }));
  const p = createProcessor(h);
  const first = p({ id: 'a' });
  const second = p({ id: 'a' });
  release();
  await expect(first).resolves.toBe('processed');
  await expect(second).resolves.toBe('duplicate');
  expect(h).toHaveBeenCalledTimes(1);
});

test('concurrent duplicate never gets success when in-flight handler fails', async () => {
  let fail!: (e: Error) => void;
  const h = vi.fn(() => new Promise<void>((_, rej) => { fail = rej; }));
  const p = createProcessor(h);
  const first = p({ id: 'a' });
  const second = p({ id: 'a' });
  fail(new Error('nope'));
  await expect(first).rejects.toThrow('nope');
  await expect(second).rejects.toThrow('nope');
});
