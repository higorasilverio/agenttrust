import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

describe('createProcessor', () => {
  it('processes once, then duplicate', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(h).toHaveBeenCalledTimes(1);
  });
  it('different ids are independent', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    await p({ id: 'a' });
    expect(await p({ id: 'b' })).toBe('processed');
    expect(h).toHaveBeenCalledTimes(2);
  });
  it('failure propagates and event can be retried', async () => {
    const h = vi.fn().mockRejectedValueOnce(new Error('boom')).mockResolvedValue(undefined);
    const p = createProcessor(h);
    await expect(p({ id: 'a' })).rejects.toThrow('boom');
    expect(await p({ id: 'a' })).toBe('processed');
    expect(h).toHaveBeenCalledTimes(2);
  });
  it('sync throw propagates', async () => {
    const p = createProcessor(() => {
      throw new Error('sync');
    });
    await expect(p({ id: 'a' })).rejects.toThrow('sync');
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
    const a = p({ id: 'a' });
    const b = p({ id: 'a' });
    release();
    expect([await a, await b]).toEqual(['processed', 'duplicate']);
    expect(h).toHaveBeenCalledTimes(1);
  });
  it('concurrent duplicate never succeeds if handler fails', async () => {
    let fail!: (e: Error) => void;
    const h = vi.fn(
      () =>
        new Promise<void>((_, rej) => {
          fail = rej;
        }),
    );
    const p = createProcessor(h);
    const a = p({ id: 'a' });
    const b = p({ id: 'a' });
    fail(new Error('boom'));
    await expect(a).rejects.toThrow('boom');
    await expect(b).rejects.toThrow('boom');
    h.mockResolvedValueOnce(undefined);
    expect(await p({ id: 'a' })).toBe('processed');
  });
});
