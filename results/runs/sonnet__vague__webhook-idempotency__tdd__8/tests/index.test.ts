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

  it('propagates handler error and allows retry of the same id', async () => {
    const err = new Error('boom');
    const handler = vi.fn().mockRejectedValueOnce(err).mockResolvedValue(undefined);
    const p = createProcessor(handler);
    await expect(p({ id: 'a' })).rejects.toBe(err);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('propagates synchronous handler throws and allows retry', async () => {
    const err = new Error('sync');
    const handler = vi.fn().mockImplementationOnce(() => { throw err; });
    const p = createProcessor(handler);
    await expect(p({ id: 'a' })).rejects.toBe(err);
    expect(await p({ id: 'a' })).toBe('processed');
  });

  it('concurrent duplicate runs handler once and returns duplicate on success', async () => {
    let release!: () => void;
    const handler = vi.fn(() => new Promise<void>((r) => { release = r; }));
    const p = createProcessor(handler);
    const first = p({ id: 'a' });
    const second = p({ id: 'a' });
    release();
    expect(await first).toBe('processed');
    expect(await second).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('concurrent duplicate never reports success when in-flight handler fails', async () => {
    const err = new Error('fail');
    let fail!: () => void;
    const handler = vi.fn()
      .mockImplementationOnce(() => new Promise<void>((_, rej) => { fail = () => rej(err); }))
      .mockResolvedValue(undefined);
    const p = createProcessor(handler);
    const first = p({ id: 'a' });
    const second = p({ id: 'a' });
    const results = Promise.allSettled([first, second]);
    fail();
    const [r1, r2] = await results;
    expect(r1.status).toBe('rejected');
    expect(r2.status).toBe('rejected');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(await p({ id: 'a' })).toBe('processed');
  });
});
