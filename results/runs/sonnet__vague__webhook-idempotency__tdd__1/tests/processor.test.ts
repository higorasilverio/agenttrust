import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

describe('createProcessor', () => {
  it('runs handler once per id and reports duplicate', async () => {
    const handler = vi.fn();
    const p = createProcessor(handler);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(await p({ id: 'b' })).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('propagates handler error (async) and allows retry', async () => {
    const handler = vi.fn().mockRejectedValueOnce(new Error('boom')).mockResolvedValue(undefined);
    const p = createProcessor(handler);
    await expect(p({ id: 'a' })).rejects.toThrow('boom');
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('propagates synchronous handler throws and allows retry', async () => {
    let n = 0;
    const p = createProcessor(() => {
      if (n++ === 0) throw new Error('sync boom');
    });
    await expect(p({ id: 'a' })).rejects.toThrow('sync boom');
    expect(await p({ id: 'a' })).toBe('processed');
  });

  it('concurrent duplicates run handler once and never succeed if it fails', async () => {
    let reject!: (e: Error) => void;
    const handler = vi.fn(() => new Promise<void>((_, r) => { reject = r; }));
    const p = createProcessor(handler);
    const first = p({ id: 'a' });
    const second = p({ id: 'a' });
    reject(new Error('boom'));
    await expect(first).rejects.toThrow('boom');
    await expect(second).rejects.toThrow('boom');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('concurrent duplicate gets duplicate when the first succeeds', async () => {
    let resolve!: () => void;
    const handler = vi.fn(() => new Promise<void>((r) => { resolve = r; }));
    const p = createProcessor(handler);
    const first = p({ id: 'a' });
    const second = p({ id: 'a' });
    resolve();
    expect(await first).toBe('processed');
    expect(await second).toBe('duplicate');
  });
});
