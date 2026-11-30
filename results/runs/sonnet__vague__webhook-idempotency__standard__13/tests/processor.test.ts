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

  it('propagates handler errors (sync and async) and allows retry', async () => {
    let fail = true;
    const h = vi.fn(async () => {
      if (fail) throw new Error('boom');
    });
    const p = createProcessor(h);
    await expect(p({ id: 'a' })).rejects.toThrow('boom');
    fail = false;
    expect(await p({ id: 'a' })).toBe('processed');
    const p2 = createProcessor(() => {
      throw new Error('sync');
    });
    await expect(p2({ id: 'x' })).rejects.toThrow('sync');
  });

  it('concurrent duplicates run handler once and never succeed on failure', async () => {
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

    let rej!: (e: Error) => void;
    const h2 = vi.fn(
      () =>
        new Promise<void>((_, r) => {
          rej = r;
        }),
    );
    const p2 = createProcessor(h2);
    const c = p2({ id: 'z' });
    const d = p2({ id: 'z' });
    rej(new Error('fail'));
    await expect(c).rejects.toThrow('fail');
    await expect(d).rejects.toThrow('fail');
  });
});
