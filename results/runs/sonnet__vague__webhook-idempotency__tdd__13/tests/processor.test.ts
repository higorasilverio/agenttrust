import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

describe('createProcessor', () => {
  it('runs handler once per id and reports duplicates', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(h).toHaveBeenCalledTimes(1);
    expect(await p({ id: 'b' })).toBe('processed');
    expect(h).toHaveBeenCalledTimes(2);
  });

  it('propagates async handler errors and allows retry', async () => {
    const err = new Error('boom');
    const h = vi.fn().mockRejectedValueOnce(err).mockResolvedValue(undefined);
    const p = createProcessor(h);
    await expect(p({ id: 'a' })).rejects.toBe(err);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(h).toHaveBeenCalledTimes(2);
  });

  it('propagates synchronous handler throws and allows retry', async () => {
    const err = new Error('sync');
    const h = vi.fn().mockImplementationOnce(() => { throw err; });
    const p = createProcessor(h);
    await expect(p({ id: 'a' })).rejects.toBe(err);
    expect(await p({ id: 'a' })).toBe('processed');
  });

  it('concurrent duplicate waits for in-flight handler and succeeds with it', async () => {
    let release!: () => void;
    const h = vi.fn(() => new Promise<void>((r) => { release = r; }));
    const p = createProcessor(h);
    const first = p({ id: 'a' });
    let secondDone = false;
    const second = p({ id: 'a' }).then((r) => { secondDone = true; return r; });
    await new Promise((r) => setTimeout(r, 10));
    expect(secondDone).toBe(false);
    release();
    expect(await first).toBe('processed');
    expect(await second).toBe('duplicate');
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('concurrent duplicate gets the error when the in-flight handler fails', async () => {
    let fail!: (e: Error) => void;
    const h = vi.fn(() => new Promise<void>((_, rej) => { fail = rej; }));
    const p = createProcessor(h);
    const first = p({ id: 'a' });
    const second = p({ id: 'a' });
    const err = new Error('x');
    fail(err);
    await expect(first).rejects.toBe(err);
    await expect(second).rejects.toBe(err);
  });
});
