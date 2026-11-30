import { describe, expect, test, vi } from 'vitest';
import { createProcessor } from '../src/index';

const deferred = () => {
  let resolve!: () => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

describe('spec rules', () => {
  test('rule 1: first event runs handler with event and returns processed', async () => {
    const handler = vi.fn();
    const p = createProcessor(handler);
    const evt = { id: 'a', payload: 1 };
    await expect(p(evt)).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledWith(evt);
  });

  test('rule 2: already processed is duplicate, handler not rerun', async () => {
    const handler = vi.fn();
    const p = createProcessor(handler);
    await p({ id: 'a' });
    await expect(p({ id: 'a' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  test('rule 3: concurrent call waits and gets duplicate on success', async () => {
    const d = deferred();
    const handler = vi.fn(() => d.promise);
    const p = createProcessor(handler);
    const first = p({ id: 'a' });
    const second = p({ id: 'a' });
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
    d.reject(err);
    await expect(first).rejects.toBe(err);
    await expect(second).rejects.toBe(err);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  test('rule 4: failure rejects and later call retries', async () => {
    const err = new Error('x');
    const handler = vi
      .fn()
      .mockRejectedValueOnce(err)
      .mockResolvedValueOnce(undefined);
    const p = createProcessor(handler);
    await expect(p({ id: 'a' })).rejects.toBe(err);
    await expect(p({ id: 'a' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  test('rule 5: sync throw becomes rejection, never throws synchronously', async () => {
    const err = new Error('sync');
    const handler = vi.fn(() => {
      throw err;
    });
    const p = createProcessor(handler);
    let result!: Promise<unknown>;
    expect(() => {
      result = p({ id: 'a' });
    }).not.toThrow();
    await expect(result).rejects.toBe(err);
    await expect(p({ id: 'a' })).rejects.toBe(err);
    expect(handler).toHaveBeenCalledTimes(2);
  });

  test('rule 5: rejected promise is a failure', async () => {
    const err = new Error('async');
    const p = createProcessor(async () => {
      throw err;
    });
    await expect(p({ id: 'a' })).rejects.toBe(err);
  });

  test('rule 6: slow event does not block another', async () => {
    const d = deferred();
    const handler = vi.fn((e: { id: string }) =>
      e.id === 'slow' ? d.promise : undefined,
    );
    const p = createProcessor(handler);
    const slow = p({ id: 'slow' });
    await expect(p({ id: 'fast' })).resolves.toBe('processed');
    d.resolve();
    await expect(slow).resolves.toBe('processed');
  });

  test('rule 7: processors have independent state', async () => {
    const handler = vi.fn();
    const p1 = createProcessor(handler);
    const p2 = createProcessor(handler);
    await p1({ id: 'a' });
    await expect(p2({ id: 'a' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });
});
