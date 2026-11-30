import { describe, it, expect, vi } from 'vitest';
import { createCache } from '../src/index';
import { deferred } from './helpers';

describe('concurrency', () => {
  it('calls the loader once for concurrent gets of one key', async () => {
    const d = deferred<number>();
    const loader = vi.fn(() => d.promise);
    const c = createCache(loader, { ttlMs: 100, now: () => 0 });
    const ps = [c.get('a'), c.get('a'), c.get('a')];
    d.resolve(7);
    expect(await Promise.all(ps)).toEqual([7, 7, 7]);
    expect(loader).toHaveBeenCalledTimes(1);
  });
});

describe('failures', () => {
  it('gives the error to all callers and does not keep it', async () => {
    const d = deferred<number>();
    const loader = vi
      .fn<(k: string) => Promise<number>>()
      .mockReturnValueOnce(d.promise)
      .mockResolvedValue(5);
    const c = createCache(loader, { ttlMs: 100, now: () => 0 });
    const p1 = c.get('a');
    const p2 = c.get('a');
    d.reject(new Error('boom'));
    await expect(p1).rejects.toThrow('boom');
    await expect(p2).rejects.toThrow('boom');
    expect(await c.get('a')).toBe(5);
    expect(loader).toHaveBeenCalledTimes(2);
  });
});
