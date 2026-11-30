import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

describe('createProcessor', () => {
  it('processes first, then reports duplicate without rerunning', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(h).toHaveBeenCalledTimes(1);
    expect(await p({ id: 'b' })).toBe('processed');
  });

  it('propagates async handler error and allows retry', async () => {
    const err = new Error('boom');
    const h = vi.fn().mockRejectedValueOnce(err).mockResolvedValue(undefined);
    const p = createProcessor(h);
    await expect(p({ id: 'a' })).rejects.toBe(err);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(h).toHaveBeenCalledTimes(2);
  });

  it('propagates sync handler throw and allows retry', async () => {
    const err = new Error('sync');
    let n = 0;
    const p = createProcessor(() => {
      if (n++ === 0) throw err;
    });
    await expect(p({ id: 'a' })).rejects.toBe(err);
    expect(await p({ id: 'a' })).toBe('processed');
  });

  it('concurrent same-id call waits and never reports success if handler fails', async () => {
    const err = new Error('fail');
    let reject!: (e: Error) => void;
    const h = vi
      .fn()
      .mockImplementationOnce(() => new Promise<void>((_, r) => (reject = r)))
      .mockResolvedValue(undefined);
    const p = createProcessor(h);
    const first = p({ id: 'a' });
    const second = p({ id: 'a' });
    reject(err);
    await expect(first).rejects.toBe(err);
    await expect(second).rejects.toBe(err);
    expect(h).toHaveBeenCalledTimes(1);
    expect(await p({ id: 'a' })).toBe('processed');
  });

  it('concurrent same-id call reports duplicate only after success', async () => {
    let resolve!: () => void;
    const h = vi.fn(() => new Promise<void>((r) => (resolve = r)));
    const p = createProcessor(h);
    const first = p({ id: 'a' });
    let settled = false;
    const second = p({ id: 'a' }).then((r) => ((settled = true), r));
    await Promise.resolve();
    expect(settled).toBe(false);
    resolve();
    expect(await first).toBe('processed');
    expect(await second).toBe('duplicate');
    expect(h).toHaveBeenCalledTimes(1);
  });
});
