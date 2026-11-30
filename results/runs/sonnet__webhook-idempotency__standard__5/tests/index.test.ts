import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

const defer = () => {
  let resolve!: () => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

describe('createProcessor', () => {
  it('processes then reports duplicate', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('concurrent calls run handler once; success -> duplicate', async () => {
    const d = defer();
    const h = vi.fn(() => d.promise);
    const p = createProcessor(h);
    const r = [p({ id: 'a' }), p({ id: 'a' }), p({ id: 'a' })];
    d.resolve();
    expect(await Promise.all(r)).toEqual(['processed', 'duplicate', 'duplicate']);
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('concurrent failure rejects all with same error, then retry runs again', async () => {
    const d = defer();
    const err = new Error('boom');
    const h = vi
      .fn()
      .mockImplementationOnce(() => d.promise)
      .mockResolvedValueOnce(undefined);
    const p = createProcessor(h);
    const a = p({ id: 'a' });
    const b = p({ id: 'a' });
    d.reject(err);
    await expect(a).rejects.toBe(err);
    await expect(b).rejects.toBe(err);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(h).toHaveBeenCalledTimes(2);
  });

  it('sync throw becomes rejection and is retryable', async () => {
    const err = new Error('sync');
    const h = vi
      .fn()
      .mockImplementationOnce(() => {
        throw err;
      })
      .mockImplementationOnce(() => {});
    const p = createProcessor(h);
    let promise!: Promise<unknown>;
    expect(() => {
      promise = p({ id: 'a' });
    }).not.toThrow();
    await expect(promise).rejects.toBe(err);
    expect(await p({ id: 'a' })).toBe('processed');
  });

  it('different ids are independent', async () => {
    const d = defer();
    const h = vi.fn((e: { id: string }) => (e.id === 'slow' ? d.promise : undefined));
    const p = createProcessor(h);
    const slow = p({ id: 'slow' });
    expect(await p({ id: 'fast' })).toBe('processed');
    d.resolve();
    await slow;
  });

  it('processors have separate state', async () => {
    const h = vi.fn();
    const p1 = createProcessor(h);
    const p2 = createProcessor(h);
    await p1({ id: 'a' });
    expect(await p2({ id: 'a' })).toBe('processed');
    expect(h).toHaveBeenCalledTimes(2);
  });
});
