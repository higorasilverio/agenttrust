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

  it('propagates failure and allows retry', async () => {
    const h = vi.fn().mockRejectedValueOnce(new Error('boom')).mockResolvedValue(undefined);
    const p = createProcessor(h);
    await expect(p({ id: 'a' })).rejects.toThrow('boom');
    expect(await p({ id: 'a' })).toBe('processed');
    expect(h).toHaveBeenCalledTimes(2);
  });

  it('handles synchronous throws', async () => {
    const p = createProcessor(() => {
      throw new Error('sync');
    });
    await expect(p({ id: 'a' })).rejects.toThrow('sync');
  });

  it('concurrent duplicates run handler once; success', async () => {
    let release!: () => void;
    const h = vi.fn(
      () =>
        new Promise<void>((r) => {
          release = r;
        }),
    );
    const p = createProcessor(h);
    const a = p({ id: 'x' });
    const b = p({ id: 'x' });
    release();
    expect(await a).toBe('processed');
    expect(await b).toBe('duplicate');
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('concurrent duplicate never succeeds when handler fails', async () => {
    let fail!: () => void;
    const h = vi.fn(
      () =>
        new Promise<void>((_, rej) => {
          fail = () => rej(new Error('bad'));
        }),
    );
    const p = createProcessor(h);
    const a = p({ id: 'x' });
    const b = p({ id: 'x' });
    fail();
    await expect(a).rejects.toThrow('bad');
    await expect(b).rejects.toThrow('bad');
    expect(h).toHaveBeenCalledTimes(1);
  });
});
