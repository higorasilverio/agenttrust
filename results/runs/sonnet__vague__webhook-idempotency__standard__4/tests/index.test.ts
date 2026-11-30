import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

describe('createProcessor', () => {
  it('runs handler once per id', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'a' })).toBe('duplicate');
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

  it('propagates error and allows retry', async () => {
    const h = vi.fn().mockRejectedValueOnce(new Error('boom')).mockResolvedValue(undefined);
    const p = createProcessor(h);
    await expect(p({ id: 'a' })).rejects.toThrow('boom');
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(h).toHaveBeenCalledTimes(2);
  });

  it('sync throw is surfaced as rejection', async () => {
    const p = createProcessor(() => {
      throw new Error('sync');
    });
    await expect(p({ id: 'a' })).rejects.toThrow('sync');
  });

  it('concurrent duplicate never gets success when handler fails', async () => {
    const h = vi.fn(() => new Promise<void>((_, rej) => setTimeout(() => rej(new Error('x')), 10)));
    const p = createProcessor(h);
    const r = await Promise.allSettled([p({ id: 'a' }), p({ id: 'a' })]);
    expect(r.every((x) => x.status === 'rejected')).toBe(true);
    expect(h).toHaveBeenCalledTimes(1);
  });
});
