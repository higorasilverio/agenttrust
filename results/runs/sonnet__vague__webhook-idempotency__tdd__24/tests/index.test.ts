import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

describe('createProcessor', () => {
  it('processes first, then reports duplicate', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(await p({ id: 'b' })).toBe('processed');
    expect(h).toHaveBeenCalledTimes(2);
  });

  it('propagates handler error (sync and async) and allows retry', async () => {
    let fail = true;
    const h = vi.fn(async () => {
      if (fail) throw new Error('boom');
    });
    const p = createProcessor(h);
    await expect(p({ id: 'a' })).rejects.toThrow('boom');
    fail = false;
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'a' })).toBe('duplicate');

    const sync = createProcessor(() => {
      throw new Error('sync');
    });
    await expect(sync({ id: 'x' })).rejects.toThrow('sync');
  });

  it('concurrent same-id calls run the handler once', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const h = vi.fn(() => gate);
    const p = createProcessor(h);
    const r1 = p({ id: 'a' });
    const r2 = p({ id: 'a' });
    release();
    expect([await r1, await r2]).toEqual(['processed', 'duplicate']);
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('concurrent duplicate never gets success when first handler fails', async () => {
    let calls = 0;
    let rejectFirst!: (e: Error) => void;
    const h = vi.fn(() => {
      calls++;
      if (calls === 1) return new Promise<void>((_, rej) => (rejectFirst = rej));
    });
    const p = createProcessor(h);
    const r1 = p({ id: 'a' });
    const r2 = p({ id: 'a' });
    rejectFirst(new Error('boom'));
    await expect(r1).rejects.toThrow('boom');
    // second caller must not be told 'duplicate' for an unhandled event
    expect(await r2).toBe('processed');
    expect(calls).toBe(2);
  });
});
