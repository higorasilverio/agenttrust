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

  it('propagates sync and async errors and allows retry', async () => {
    let n = 0;
    const p = createProcessor(() => {
      if (n++ === 0) throw new Error('sync');
    });
    await expect(p({ id: 'a' })).rejects.toThrow('sync');
    expect(await p({ id: 'a' })).toBe('processed');
    let m = 0;
    const q = createProcessor(async () => {
      if (m++ === 0) throw new Error('async');
    });
    await expect(q({ id: 'a' })).rejects.toThrow('async');
    expect(await q({ id: 'a' })).toBe('processed');
  });

  it('concurrent duplicates run handler once', async () => {
    const h = vi.fn(async () => {
      await new Promise((r) => setTimeout(r, 10));
    });
    const p = createProcessor(h);
    const r = await Promise.all([p({ id: 'a' }), p({ id: 'a' })]);
    expect(r).toEqual(['processed', 'duplicate']);
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('concurrent duplicate never succeeds when first fails', async () => {
    let n = 0;
    const h = vi.fn(async () => {
      await new Promise((r) => setTimeout(r, 10));
      if (n++ === 0) throw new Error('boom');
    });
    const p = createProcessor(h);
    const [a, b] = await Promise.allSettled([p({ id: 'a' }), p({ id: 'a' })]);
    expect(a.status).toBe('rejected');
    expect(b).toEqual({ status: 'fulfilled', value: 'processed' });
    expect(h).toHaveBeenCalledTimes(2);
  });
});
