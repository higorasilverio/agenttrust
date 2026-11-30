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

  it('handles distinct ids separately', async () => {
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

  it('propagates handler error and allows retry', async () => {
    let n = 0;
    const h = vi.fn(() => {
      if (n++ === 0) throw new Error('boom');
    });
    const p = createProcessor(h);
    await expect(p({ id: 'a' })).rejects.toThrow('boom');
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'a' })).toBe('duplicate');
  });

  it('concurrent duplicate never succeeds when handler fails', async () => {
    let n = 0;
    const h = vi.fn(async () => {
      await new Promise((r) => setTimeout(r, 10));
      if (n++ === 0) throw new Error('boom');
    });
    const p = createProcessor(h);
    const r = await Promise.allSettled([p({ id: 'a' }), p({ id: 'a' })]);
    expect(r[0].status).toBe('rejected');
    expect(r[1].status).toBe('rejected');
    expect(await p({ id: 'a' })).toBe('processed');
    expect(h).toHaveBeenCalledTimes(2);
  });
});
