import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

describe('createProcessor', () => {
  it('processes first time, duplicate after, handler runs once per id', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(await p({ id: 'b' })).toBe('processed');
    expect(h).toHaveBeenCalledTimes(2);
  });

  it('propagates handler error and allows retry', async () => {
    const err = new Error('boom');
    const h = vi.fn().mockRejectedValueOnce(err).mockResolvedValue(undefined);
    const p = createProcessor(h);
    await expect(p({ id: 'a' })).rejects.toBe(err);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(h).toHaveBeenCalledTimes(2);
  });

  it('handles synchronous throws as rejections and allows retry', async () => {
    const err = new Error('sync');
    const h = vi.fn().mockImplementationOnce(() => { throw err; });
    const p = createProcessor(h);
    await expect(p({ id: 'a' })).rejects.toBe(err);
    expect(await p({ id: 'a' })).toBe('processed');
  });

  it('concurrent same-id: handler runs once, duplicate only after success', async () => {
    let release!: () => void;
    const h = vi.fn(() => new Promise<void>((r) => { release = r; }));
    const p = createProcessor(h);
    const first = p({ id: 'a' });
    const second = p({ id: 'a' });
    release();
    expect(await first).toBe('processed');
    expect(await second).toBe('duplicate');
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('concurrent same-id: if in-flight handler fails, the other caller also gets the error', async () => {
    const err = new Error('fail');
    let fail!: () => void;
    const h = vi.fn(() => new Promise<void>((_, rej) => { fail = () => rej(err); }));
    const p = createProcessor(h);
    const first = p({ id: 'a' });
    const second = p({ id: 'a' });
    fail();
    await expect(first).rejects.toBe(err);
    await expect(second).rejects.toBe(err);
    expect(h).toHaveBeenCalledTimes(1);
  });
});
