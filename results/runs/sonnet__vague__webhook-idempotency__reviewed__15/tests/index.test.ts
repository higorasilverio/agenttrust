import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

describe('createProcessor', () => {
  it('runs once per id', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(await p({ id: 'b' })).toBe('processed');
    expect(h).toHaveBeenCalledTimes(2);
  });

  it('propagates errors (sync and async) and allows retry', async () => {
    let n = 0;
    const h = vi.fn(() => {
      if (n++ === 0) throw new Error('boom');
    });
    const p = createProcessor(h);
    await expect(p({ id: 'a' })).rejects.toThrow('boom');
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'a' })).toBe('duplicate');
    const p2 = createProcessor(async () => {
      throw new Error('async');
    });
    await expect(p2({ id: 'x' })).rejects.toThrow('async');
  });

  it('concurrent duplicates run handler once and wait for result', async () => {
    let release!: () => void;
    const h = vi.fn(
      () =>
        new Promise<void>((r) => {
          release = r;
        }),
    );
    const p = createProcessor(h);
    const a = p({ id: 'a' });
    const b = p({ id: 'a' });
    let bDone = false;
    b.then(() => {
      bDone = true;
    });
    await Promise.resolve();
    expect(bDone).toBe(false);
    release();
    expect(await a).toBe('processed');
    expect(await b).toBe('duplicate');
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('concurrent duplicate never succeeds if first fails', async () => {
    let calls = 0;
    const h = vi.fn(async () => {
      if (calls++ === 0) {
        await new Promise((r) => setTimeout(r, 5));
        throw new Error('fail');
      }
    });
    const p = createProcessor(h);
    const a = p({ id: 'a' });
    const b = p({ id: 'a' });
    await expect(a).rejects.toThrow('fail');
    expect(await b).toBe('processed');
    expect(h).toHaveBeenCalledTimes(2);
    expect(await p({ id: 'a' })).toBe('duplicate');
  });
});
