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

    const q = createProcessor(() => {
      throw new Error('sync');
    });
    await expect(q({ id: 'x' })).rejects.toThrow('sync');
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

  it('concurrent duplicate never gets success when first fails', async () => {
    const rejecters: Array<(e: Error) => void> = [];
    const resolvers: Array<() => void> = [];
    const h = vi.fn(
      () =>
        new Promise<void>((res, rej) => {
          resolvers.push(res);
          rejecters.push(rej);
        }),
    );
    const p = createProcessor(h);
    const r1 = p({ id: 'a' });
    const r2 = p({ id: 'a' });
    const r1res = r1.then(
      () => 'ok',
      (e) => (e as Error).message,
    );
    rejecters[0](new Error('boom'));
    expect(await r1res).toBe('boom');
    await new Promise((r) => setTimeout(r, 0));
    // second caller retries the handler itself
    expect(h).toHaveBeenCalledTimes(2);
    resolvers[1]();
    expect(await r2).toBe('processed');
  });
});
