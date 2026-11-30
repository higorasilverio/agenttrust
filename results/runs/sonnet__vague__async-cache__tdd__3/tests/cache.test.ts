import { describe, it, expect, vi } from 'vitest';
import { createCache } from '../src/index';

describe('options', () => {
  it.each([-1, NaN, Infinity, 'x' as any, undefined as any])('rejects ttlMs %s', (ttlMs) => {
    expect(() => createCache(async () => 1, { ttlMs })).toThrow(RangeError);
  });
  it('rejects non-function now', () => {
    expect(() => createCache(async () => 1, { ttlMs: 10, now: 5 as any })).toThrow(RangeError);
  });
  it('rejects missing options', () => {
    expect(() => createCache(async () => 1, undefined as any)).toThrow(RangeError);
  });
});

describe('get and ttl', () => {
  it('loads a value and reuses it within ttl', async () => {
    let t = 0;
    const loader = vi.fn(async (k: string) => k + '!');
    const c = createCache(loader, { ttlMs: 100, now: () => t });
    expect(await c.get('a')).toBe('a!');
    t = 99;
    expect(await c.get('a')).toBe('a!');
    expect(loader).toHaveBeenCalledTimes(1);
  });
  it('reloads after ttl', async () => {
    let t = 0;
    const loader = vi.fn(async () => 1);
    const c = createCache(loader, { ttlMs: 100, now: () => t });
    await c.get('a');
    t = 100;
    await c.get('a');
    expect(loader).toHaveBeenCalledTimes(2);
  });
  it('caches keys independently', async () => {
    const loader = vi.fn(async (k: string) => k);
    const c = createCache(loader, { ttlMs: 100, now: () => 0 });
    await c.get('a');
    await c.get('b');
    expect(loader).toHaveBeenCalledTimes(2);
  });
});
