import { describe, expect, test, vi } from 'vitest';
import { createProcessor } from '../src/index';

function deferred() {
  let resolve!: () => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('rules', () => {
  test('rule 1: first time runs handler with the event and returns processed', async () => {
    const handler = vi.fn();
    const p = createProcessor(handler);
    const evt = { id: 'a', payload: { x: 1 } };
    await expect(p(evt)).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledWith(evt);
  });

  test('rule 2: already processed is duplicate, handler not rerun', async () => {
    const handler = vi.fn();
    const p = createProcessor(handler);
    await p({ id: 'a' });
    await expect(p({ id: 'a' })).resolves.toBe('duplicate');
    await expect(p({ id: 'a' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  test('rule 3: concurrent call waits and gets duplicate on success', async () => {
    const d = deferred();
    const handler = vi.fn(() => d.promise);
    const p = createProcessor(handler);
    const first = p({ id: 'a' });
    const second = p({ id: 'a' });
    let secondSettled = false;
    second.then(() => (secondSettled = true));
    await Promise.resolve();
    await Promise.resolve();
    expect(secondSettled).toBe(false);
    d.resolve();
    await expect(first).resolves.toBe('processed');
    await expect(second).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  test('rule 3: concurrent call rejects with same error on failure', async () => {
    const d = deferred();
    const handler = vi.fn(() => d.promise);
    const p = createProcessor(handler);
    const err = new Error('boom');
    const first = p({ id: 'a' });
    const second = p({ id: 'a' });
    const r1 = expect(first).rejects.toBe(err);
    const r2 = expect(second).rejects.toBe(err);
    d.reject(err);
    await r1;
    await r2;
    expect(handler).toHaveBeenCalledTimes(1);
  });

  test('rule 4: failure rejects with handler error and later call retries', async () => {
    const err = new Error('fail');
    const handler = vi
      .fn<(e: { id: string }) => Promise<void>>()
      .mockRejectedValueOnce(err)
      .mockResolvedValueOnce(undefined);
    const p = createProcessor(handler);
    await expect(p({ id: 'a' })).rejects.toBe(err);
    await expect(p({ id: 'a' })).resolves.toBe('processed');
    await expect(p({ id: 'a' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  test('rule 5: synchronous throw is a rejection, never a sync throw', async () => {
    const err = new Error('sync');
    let calls = 0;
    const p = createProcessor(() => {
      calls++;
      if (calls === 1) throw err;
    });
    let promise!: Promise<unknown>;
    expect(() => {
      promise = p({ id: 'a' });
    }).not.toThrow();
    await expect(promise).rejects.toBe(err);
    await expect(p({ id: 'a' })).resolves.toBe('processed');
  });

  test('rule 5: rejected promise from handler is a failure', async () => {
    const err = new Error('async');
    const p = createProcessor(() => Promise.reject(err));
    await expect(p({ id: 'a' })).rejects.toBe(err);
  });

  test('rule 6: slow event does not block another', async () => {
    const d = deferred();
    const handler = vi.fn((e: { id: string }) => (e.id === 'slow' ? d.promise : undefined));
    const p = createProcessor(handler);
    const slow = p({ id: 'slow' });
    await expect(p({ id: 'fast' })).resolves.toBe('processed');
    d.resolve();
    await expect(slow).resolves.toBe('processed');
  });

  test('rule 6: failure of one id does not affect another', async () => {
    const p = createProcessor((e) => {
      if (e.id === 'bad') throw new Error('x');
    });
    await expect(p({ id: 'bad' })).rejects.toThrow('x');
    await expect(p({ id: 'good' })).resolves.toBe('processed');
  });

  test('rule 7: processors have independent state', async () => {
    const h1 = vi.fn();
    const h2 = vi.fn();
    const p1 = createProcessor(h1);
    const p2 = createProcessor(h2);
    await p1({ id: 'a' });
    await expect(p2({ id: 'a' })).resolves.toBe('processed');
    expect(h1).toHaveBeenCalledTimes(1);
    expect(h2).toHaveBeenCalledTimes(1);
  });
});
