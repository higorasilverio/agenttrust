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

  it('propagates errors and allows retry', async () => {
    let n = 0;
    const h = vi.fn(async () => {
      if (++n === 1) throw new Error('boom');
    });
    const p = createProcessor(h);
    await expect(p({ id: 'a' })).rejects.toThrow('boom');
    expect(await p({ id: 'a' })).toBe('processed');
    const s = createProcessor(() => {
      throw new Error('sync');
    });
    await expect(s({ id: 'x' })).rejects.toThrow('sync');
  });

  it('concurrent duplicates run handler once and wait for it', async () => {
    let release!: () => void;
    const h = vi.fn(() => new Promise<void>((r) => (release = r)));
    const p = createProcessor(h);
    const a = p({ id: 'a' });
    const b = p({ id: 'a' });
    release();
    expect(await a).toBe('processed');
    expect(await b).toBe('duplicate');
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('concurrent duplicate never succeeds if handler fails', async () => {
    let fail!: (e: Error) => void;
    const h = vi.fn(() => new Promise<void>((_, rej) => (fail = rej)));
    const p = createProcessor(h);
    const a = p({ id: 'a' });
    const b = p({ id: 'a' });
    fail(new Error('boom'));
    await expect(a).rejects.toThrow('boom');
    await expect(b).rejects.toThrow('boom');
    h.mockImplementationOnce(async () => {});
    expect(await p({ id: 'a' })).toBe('processed');
  });
});
