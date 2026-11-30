import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

describe('createProcessor', () => {
  it('processes first, flags repeat as duplicate, handler runs once', async () => {
    const handler = vi.fn();
    const p = createProcessor(handler);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(await p({ id: 'b' })).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('propagates async handler error and allows retry', async () => {
    const err = new Error('boom');
    const handler = vi.fn().mockRejectedValueOnce(err).mockResolvedValue(undefined);
    const p = createProcessor(handler);
    await expect(p({ id: 'a' })).rejects.toBe(err);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('propagates sync handler throw and allows retry', async () => {
    const err = new Error('sync');
    const handler = vi.fn().mockImplementationOnce(() => { throw err; });
    const p = createProcessor(handler);
    await expect(p({ id: 'a' })).rejects.toBe(err);
    expect(await p({ id: 'a' })).toBe('processed');
  });

  it('concurrent duplicate waits for in-flight handler and never reports success if it fails', async () => {
    const err = new Error('fail');
    let reject!: (e: Error) => void;
    const handler = vi.fn().mockImplementationOnce(
      () => new Promise<void>((_, r) => { reject = r; }),
    );
    const p = createProcessor(handler);
    const first = p({ id: 'a' });
    const second = p({ id: 'a' });
    const f = expect(first).rejects.toBe(err);
    const s = expect(second).rejects.toBe(err);
    reject(err);
    await f;
    await s;
    expect(handler).toHaveBeenCalledTimes(1);
    expect(await p({ id: 'a' })).toBe('processed');
  });

  it('concurrent duplicate gets duplicate once in-flight handler succeeds', async () => {
    let resolve!: () => void;
    const handler = vi.fn().mockImplementationOnce(
      () => new Promise<void>((r) => { resolve = r; }),
    );
    const p = createProcessor(handler);
    const first = p({ id: 'a' });
    const second = p({ id: 'a' });
    resolve();
    expect(await first).toBe('processed');
    expect(await second).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });
});
