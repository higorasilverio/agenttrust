import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

describe('createProcessor', () => {
  it('processes once, then reports duplicate', async () => {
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

  it('concurrent duplicates run handler once', async () => {
    const h = vi.fn(() => new Promise<void>((r) => setTimeout(r, 10)));
    const p = createProcessor(h);
    const r = await Promise.all([p({ id: 'a' }), p({ id: 'a' })]);
    expect(r).toEqual(['processed', 'duplicate']);
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('propagates sync and async errors and allows retry', async () => {
    const h = vi
      .fn()
      .mockRejectedValueOnce(new Error('boom'))
      .mockImplementationOnce(() => {
        throw new Error('sync');
      });
    const p = createProcessor(h);
    await expect(p({ id: 'a' })).rejects.toThrow('boom');
    await expect(p({ id: 'a' })).rejects.toThrow('sync');
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'a' })).toBe('duplicate');
  });

  it('concurrent caller never gets success when in-flight handler fails', async () => {
    const h = vi.fn().mockImplementationOnce(
      () => new Promise<void>((_, rej) => setTimeout(() => rej(new Error('boom')), 10)),
    );
    const p = createProcessor(h);
    const [a, b] = await Promise.allSettled([p({ id: 'a' }), p({ id: 'a' })]);
    expect(a.status).toBe('rejected');
    expect(b.status).toBe('rejected');
    expect(await p({ id: 'a' })).toBe('processed');
  });
});
