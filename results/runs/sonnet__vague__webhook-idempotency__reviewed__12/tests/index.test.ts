import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

describe('createProcessor', () => {
  it('processes once, then reports duplicate', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(await p({ id: 'b' })).toBe('processed');
    expect(h).toHaveBeenCalledTimes(2);
  });

  it('propagates handler error and allows retry', async () => {
    let fail = true;
    const h = vi.fn(() => {
      if (fail) throw new Error('boom');
    });
    const p = createProcessor(h);
    await expect(p({ id: 'a' })).rejects.toThrow('boom');
    fail = false;
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'a' })).toBe('duplicate');
  });

  it('concurrent duplicates run handler once', async () => {
    const h = vi.fn(() => new Promise<void>((r) => setTimeout(r, 10)));
    const p = createProcessor(h);
    const r = await Promise.all([p({ id: 'a' }), p({ id: 'a' })]);
    expect(r).toEqual(['processed', 'duplicate']);
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('concurrent duplicate never succeeds when handler fails', async () => {
    const h = vi.fn(async () => {
      await new Promise((r) => setTimeout(r, 10));
      throw new Error('boom');
    });
    const p = createProcessor(h);
    const r = await Promise.allSettled([p({ id: 'a' }), p({ id: 'a' })]);
    expect(r.map((x) => x.status)).toEqual(['rejected', 'rejected']);
    expect(h).toHaveBeenCalledTimes(1);
  });
});
