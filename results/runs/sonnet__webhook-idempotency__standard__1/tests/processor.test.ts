import { describe, it, expect, vi } from 'vitest';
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

describe('createProcessor', () => {
  it('processes first, then duplicate', async () => {
    const handler = vi.fn();
    const p = createProcessor(handler);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('concurrent calls wait and resolve duplicate on success', async () => {
    const d = deferred();
    const handler = vi.fn(() => d.promise);
    const p = createProcessor(handler);
    const r1 = p({ id: 'a' });
    const r2 = p({ id: 'a' });
    d.resolve();
    expect(await r1).toBe('processed');
    expect(await r2).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('concurrent calls reject with same error on failure, then retry runs', async () => {
    const d = deferred();
    const err = new Error('boom');
    const handler = vi.fn().mockImplementationOnce(() => d.promise).mockResolvedValue(undefined);
    const p = createProcessor(handler);
    const r1 = p({ id: 'a' });
    const r2 = p({ id: 'a' });
    d.reject(err);
    await expect(r1).rejects.toBe(err);
    await expect(r2).rejects.toBe(err);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('handles synchronous throws as rejections', async () => {
    const err = new Error('sync');
    const handler = vi.fn().mockImplementationOnce(() => {
      throw err;
    });
    const p = createProcessor(handler);
    let promise!: Promise<unknown>;
    expect(() => {
      promise = p({ id: 'a' });
    }).not.toThrow();
    await expect(promise).rejects.toBe(err);
    expect(await p({ id: 'a' })).toBe('processed');
  });

  it('different ids are independent', async () => {
    const d = deferred();
    const handler = vi.fn((e: { id: string }) => (e.id === 'slow' ? d.promise : undefined));
    const p = createProcessor(handler);
    const slow = p({ id: 'slow' });
    expect(await p({ id: 'fast' })).toBe('processed');
    d.resolve();
    expect(await slow).toBe('processed');
  });

  it('processors have separate state', async () => {
    const handler = vi.fn();
    const p1 = createProcessor(handler);
    const p2 = createProcessor(handler);
    expect(await p1({ id: 'a' })).toBe('processed');
    expect(await p2({ id: 'a' })).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });
});
