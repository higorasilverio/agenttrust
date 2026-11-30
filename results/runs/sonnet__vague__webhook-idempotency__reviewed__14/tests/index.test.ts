import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

describe('createProcessor', () => {
  it('processes once, then duplicate', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(await p({ id: 'b' })).toBe('processed');
    expect(h).toHaveBeenCalledTimes(2);
  });

  it('propagates errors and allows retry', async () => {
    const h = vi.fn().mockRejectedValueOnce(new Error('boom')).mockResolvedValue(undefined);
    const p = createProcessor(h);
    await expect(p({ id: 'a' })).rejects.toThrow('boom');
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'a' })).toBe('duplicate');
  });

  it('handles synchronous throws', async () => {
    const h = vi.fn().mockImplementationOnce(() => {
      throw new Error('sync');
    });
    const p = createProcessor(h);
    await expect(p({ id: 'a' })).rejects.toThrow('sync');
    expect(await p({ id: 'a' })).toBe('processed');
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
    expect([await r1, await r2]).toEqual(['processed', 'duplicate']);
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('concurrent duplicate never succeeds if handler fails', async () => {
    let fail!: (e: Error) => void;
    const h = vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise<void>((_, rej) => {
            fail = rej;
          }),
      )
      .mockResolvedValue(undefined);
    const p = createProcessor(h);
    const r1 = p({ id: 'a' });
    const r2 = p({ id: 'a' });
    fail(new Error('boom'));
    await expect(r1).rejects.toThrow('boom');
    await expect(r2).rejects.toThrow('boom');
    expect(await p({ id: 'a' })).toBe('processed');
  });
});
