import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

describe('createProcessor', () => {
  it('runs handler once per id and reports duplicate', async () => {
    const handler = vi.fn();
    const p = createProcessor(handler);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(await p({ id: 'b' })).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('propagates handler error and allows retry (async)', async () => {
    const err = new Error('boom');
    const handler = vi.fn().mockRejectedValueOnce(err).mockResolvedValue(undefined);
    const p = createProcessor(handler);
    await expect(p({ id: 'a' })).rejects.toBe(err);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('propagates synchronous handler throw and allows retry', async () => {
    const err = new Error('sync');
    const handler = vi
      .fn()
      .mockImplementationOnce(() => {
        throw err;
      })
      .mockReturnValue(undefined);
    const p = createProcessor(handler);
    await expect(p({ id: 'a' })).rejects.toBe(err);
    expect(await p({ id: 'a' })).toBe('processed');
  });

  it('concurrent same id runs handler once; duplicate waits for success', async () => {
    let release!: () => void;
    const handler = vi.fn(() => new Promise<void>((r) => (release = r)));
    const p = createProcessor(handler);
    const first = p({ id: 'a' });
    let secondDone = false;
    const second = p({ id: 'a' }).then((r) => {
      secondDone = true;
      return r;
    });
    await Promise.resolve();
    await Promise.resolve();
    expect(secondDone).toBe(false);
    release();
    expect(await first).toBe('processed');
    expect(await second).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('concurrent duplicate never succeeds when in-flight handler fails', async () => {
    const err = new Error('fail');
    let reject!: (e: Error) => void;
    const handler = vi
      .fn()
      .mockImplementationOnce(() => new Promise<void>((_, rej) => (reject = rej)))
      .mockResolvedValue(undefined);
    const p = createProcessor(handler);
    const first = p({ id: 'a' });
    const second = p({ id: 'a' });
    reject(err);
    await expect(first).rejects.toBe(err);
    await expect(second).rejects.toBe(err);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });
});
