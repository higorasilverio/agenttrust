import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

describe('createProcessor', () => {
  it('processes once then reports duplicate', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('handles different ids independently', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'b' })).toBe('processed');
    expect(h).toHaveBeenCalledTimes(2);
  });

  it('propagates handler error and allows retry', async () => {
    const h = vi.fn().mockRejectedValueOnce(new Error('boom')).mockResolvedValue(undefined);
    const p = createProcessor(h);
    await expect(p({ id: 'a' })).rejects.toThrow('boom');
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(h).toHaveBeenCalledTimes(2);
  });

  it('propagates synchronous handler throws', async () => {
    const p = createProcessor(() => {
      throw new Error('sync');
    });
    await expect(p({ id: 'a' })).rejects.toThrow('sync');
  });

  it('concurrent duplicates run handler once', async () => {
    let release!: () => void;
    const h = vi.fn(
      () =>
        new Promise<void>((r) => {
          release = r;
        }),
    );
    const p = createProcessor(h);
    const r1 = p({ id: 'a' });
    const r2 = p({ id: 'a' });
    release();
    expect(await r1).toBe('processed');
    expect(await r2).toBe('duplicate');
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('concurrent duplicate never succeeds when first attempt fails', async () => {
    let calls = 0;
    let fail!: (e: Error) => void;
    const h = vi.fn(() => {
      calls++;
      if (calls === 1) {
        return new Promise<void>((_, rej) => {
          fail = rej;
        });
      }
    });
    const p = createProcessor(h);
    const r1 = p({ id: 'a' });
    const r2 = p({ id: 'a' });
    fail(new Error('boom'));
    await expect(r1).rejects.toThrow('boom');
    expect(await r2).toBe('processed');
    expect(h).toHaveBeenCalledTimes(2);
  });
});
