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
    await p({ id: 'a' });
    expect(await p({ id: 'b' })).toBe('processed');
    expect(h).toHaveBeenCalledTimes(2);
  });

  it('propagates handler errors and allows retry', async () => {
    const h = vi.fn().mockRejectedValueOnce(new Error('boom')).mockResolvedValue(undefined);
    const p = createProcessor(h);
    await expect(p({ id: 'a' })).rejects.toThrow('boom');
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(h).toHaveBeenCalledTimes(2);
  });

  it('propagates synchronous handler throws', async () => {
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
    const a = p({ id: 'a' });
    const b = p({ id: 'a' });
    release();
    expect(await a).toBe('processed');
    expect(await b).toBe('duplicate');
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('concurrent duplicate never succeeds if in-flight handler fails', async () => {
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
    const a = p({ id: 'a' });
    const b = p({ id: 'a' });
    const aRes = expect(a).rejects.toThrow('boom');
    fail(new Error('boom'));
    await aRes;
    // b retries the handler itself, so success is real
    expect(await b).toBe('processed');
    expect(h).toHaveBeenCalledTimes(2);
  });
});
